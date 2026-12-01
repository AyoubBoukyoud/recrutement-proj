/** Profile column names, as the API reports them, in words a candidate uses. */
const FIELD_LABELS: Record<string, string> = {
  first_name: 'first name',
  last_name: 'last name',
  date_of_birth: 'date of birth',
  profession: 'profession',
  specialization: 'specialisation',
  years_of_experience: 'years of experience',
  educations: 'education',
  languages: 'languages',
};

export const fieldLabel = (key: string): string => FIELD_LABELS[key] ?? key.replace(/_/g, ' ');
