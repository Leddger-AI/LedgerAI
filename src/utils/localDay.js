const two = (number) => String(number).padStart(2, '0');

/** A date's day in the person's own time zone, as YYYY-MM-DD. toISOString()
    gives the day in London, which differs for part of every day elsewhere. */
export const localDay = (date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
