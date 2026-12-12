// Some CSSOM names also carry native data on specific elements.
export const isNativeValue = (tag: string, name: string, value: unknown) =>
    (name === 'volume' && (tag === 'audio' || tag === 'video')) ||
    ((name === 'x' || name === 'y') && (tag === 'text' || tag === 'tspan')) ||
    // SVG path data starts with moveto. CSS path(...), var(...) and none remain styles.
    (name === 'd' && tag === 'path' && typeof value === 'string' && /^\s*[Mm]\s*[+.\d-]/.test(value))
