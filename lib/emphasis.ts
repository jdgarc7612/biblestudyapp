/** **bold** or *italic* in AI answers (the asterisks hug the words, so "5 * 3" stays as it is). */
export const EMPHASIS = /(\*\*[^*]+\*\*|\*[^*\s](?:[^*]*[^*\s])?\*)/g;
export const BOLD = /^\*\*([^*]+)\*\*$/;
export const ITALIC = /^\*([^*\s](?:[^*]*[^*\s])?)\*$/;
