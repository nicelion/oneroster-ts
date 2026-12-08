import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { OneRosterDataset } from '@nicelion/oneroster-ts';
import { exportFiles } from '#lib/export-selection.js';
import type { RosterScenario, RosterScenarioInput } from '#lib/roster-scenario.js';
import { graduationCandidates } from './apply-grade-progression';
import { applyRosterScenario, rosterRecordChanges } from './apply-roster-scenario';
import { withDatabase } from './district-profiles';
import { RosterInputError } from './district-roster';
import { getRosterSnapshot, readRosterSnapshot } from './roster-snapshots';

const previewKey = randomBytes(32);

type PreviewClaim = RosterScenario & {
	districtId: string;
	resultDigest: string;
};

function digest(dataset: OneRosterDataset) {
	return createHash('sha256').update(JSON.stringify(dataset)).digest('hex');
}

function signature(payload: string) {
	return createHmac('sha256', previewKey).update(payload).digest();
}

function previewToken(claim: PreviewClaim) {
	const payload = Buffer.from(JSON.stringify(claim)).toString('base64url');
	return `${payload}.${signature(payload).toString('base64url')}`;
}

function readPreviewToken(token: string, districtId: string): PreviewClaim {
	const [payload, encodedSignature, extra] = token.split('.');
	const supplied = Buffer.from(encodedSignature ?? '', 'base64url');
	const expected = signature(payload);
	if (
		extra !== undefined ||
		supplied.length !== expected.length ||
		!timingSafeEqual(supplied, expected)
	) {
		throw new RosterInputError('Preview the roster change before saving it.');
	}
	const claim = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as PreviewClaim;
	if (claim.districtId !== districtId) {
		throw new RosterInputError('Preview the roster change before saving it.');
	}
	return claim;
}

function validateDates(effectiveDate: string, modifiedAt: string, previousDate?: string) {
	const date = new Date(`${effectiveDate}T00:00:00.000Z`);
	if (
		!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate) ||
		!Number.isFinite(date.getTime()) ||
		date.toISOString().slice(0, 10) !== effectiveDate
	) {
		throw new RosterInputError('Enter a valid Effective date.');
	}
	if (previousDate && effectiveDate < previousDate) {
		throw new RosterInputError(`Choose an Effective date on or after ${previousDate}.`);
	}
	if (!modifiedAt.includes('T') || !Number.isFinite(Date.parse(modifiedAt))) {
		throw new RosterInputError('Enter a valid modification timestamp.');
	}
}

export function previewRosterScenario(
	districtId: string,
	input: RosterScenarioInput,
	modifiedAt: string
) {
	const source = getRosterSnapshot(districtId);
	if (!source) throw new RosterInputError('Generate the baseline roster first.');
	validateDates(input.effectiveDate, modifiedAt, source.scenario?.effectiveDate);

	const { dataset, operations } = applyRosterScenario(source.dataset, input);
	const scenario: RosterScenario = {
		...input,
		operations,
		modifiedAt: new Date(modifiedAt).toISOString(),
		sourceRevision: source.revision
	};
	return {
		...scenario,
		changes: rosterRecordChanges(source.dataset, dataset),
		graduationCandidates: operations.some(
			({ kind }) => kind === 'advance-grade' || kind === 'graduation'
		)
			? graduationCandidates(source.dataset, input.effectiveDate)
			: [],
		token: previewToken({ ...scenario, districtId, resultDigest: digest(dataset) })
	};
}

export function saveRosterScenario(districtId: string, token: string): number {
	const claim = readPreviewToken(token, districtId);
	return withDatabase((db) => {
		db.exec('BEGIN IMMEDIATE');
		try {
			const source = readRosterSnapshot(db, districtId);
			if (source?.revision !== claim.sourceRevision) {
				throw new RosterInputError(
					'The roster revision changed. Preview the change again before saving.'
				);
			}
			const { dataset, operations } = applyRosterScenario(source.dataset, claim);
			if (digest(dataset) !== claim.resultDigest) {
				throw new RosterInputError(
					'The previewed result changed. Preview the change again before saving.'
				);
			}

			const revision = source.revision + 1;
			const counts = Object.fromEntries(exportFiles.map((file) => [file, dataset[file].length]));
			db.prepare(
				`INSERT INTO roster_snapshots (district_id, revision, dataset, file_counts)
				 VALUES (?, ?, ?, ?)`
			).run(districtId, revision, JSON.stringify(dataset), JSON.stringify(counts));
			db.prepare(
				`INSERT INTO roster_scenarios (district_id, revision, source_revision, effective_date, modified_at, operations)
				 VALUES (?, ?, ?, ?, ?, ?)`
			).run(
				districtId,
				revision,
				claim.sourceRevision,
				claim.effectiveDate,
				claim.modifiedAt,
				JSON.stringify(operations)
			);
			db.exec('COMMIT');
			return revision;
		} catch (cause) {
			db.exec('ROLLBACK');
			throw cause;
		}
	});
}
