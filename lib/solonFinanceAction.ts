/** Supplemental cue for free-form spoken replies; localized fillers use an explicit flag. */
export function isFinanceLookupLine(text: string): boolean {
    const line = text.replace(/[’‘]/g, "'");
    return /\b(?:i(?:'m| am| will|'ll)|let me)\s+(?:just\s+)?(?:looking?\s+(?:at|through|over|into)|check(?:ing)?|review(?:ing)?|pull(?:ing)? up|go(?:ing)? through)\s+(?:(?:your|the|those)\s+)?(?:finances|numbers|accounts?|transactions?|spending|budget|balance|statements?)\b/i.test(line);
}
