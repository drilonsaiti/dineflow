export function elapsedMinutes(createdAt: string, now = Date.now()): number {
    return Math.floor((now - new Date(createdAt).getTime()) / 60000);
}

export function formatElapsed(createdAt: string, now = Date.now()): string {
    const mins = elapsedMinutes(createdAt, now);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m`;
    return `${Math.floor(mins / 60)}h ${mins % 60}m`;
}