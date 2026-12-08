import { listDistrictProfiles } from '#lib/server/district-profiles.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({ districts: listDistrictProfiles() });
