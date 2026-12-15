export const emailTemplateVariables = {
	firstName: 'First name',
	lastName: 'Last name',
	districtAbbreviation: 'District abbreviation',
	schoolAbbreviation: 'School abbreviation'
} as const;

type EmailTemplateVariable = keyof typeof emailTemplateVariables;
type EmailTemplateValues = Record<EmailTemplateVariable, string | undefined>;

export function renderEmailTemplate(template: string, values: EmailTemplateValues) {
	const missing = new Set<string>();
	const unknown = new Set<string>();
	const address = template.trim().replace(/\{([^{}]+)\}/g, (token: string, key: string) => {
		if (!Object.hasOwn(emailTemplateVariables, key)) {
			unknown.add(token);
			return token;
		}

		const value = values[key as EmailTemplateVariable]?.trim();
		if (value) return value;
		missing.add(token);
		return token;
	});

	return { address, missing: [...missing], unknown: [...unknown] };
}
