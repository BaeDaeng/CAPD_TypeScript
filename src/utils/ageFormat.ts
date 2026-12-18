export const formatAge = (age: number | string | null | undefined): string => {
  if (age === undefined || age === null || age === '') return '-';
  return `만 ${age}세`;
};
