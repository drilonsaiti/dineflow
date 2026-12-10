export function venueDate(timezone: string, instant = new Date()) {
    const civil = new Intl.DateTimeFormat('sv-SE', {timeZone: timezone, year:'numeric', month:'2-digit', day:'2-digit'}).format(instant);
    return new Date(civil + 'T00:00:00.000Z');
}

// Find the first instant of a civil date, including DST changes at midnight.
export function localMidnight(date: Date, timezone: string) {
    let low = date.getTime() - 36 * 3600000;
    let high = date.getTime() + 36 * 3600000;
    const format = new Intl.DateTimeFormat('sv-SE', {timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit'});
    const target = date.toISOString().slice(0,10);
    while (high - low > 1) {
        const middle = Math.floor((high + low) / 2);
        if (format.format(middle) < target) low = middle;
        else high = middle;
    }
    return new Date(high);
}
