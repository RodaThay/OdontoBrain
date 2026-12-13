// Clinical notes and messages are plain text. Keep line breaks and template tags such as {{paciente}}.
export function plainText(text: string) {
  return text
    .replace(/<!--[\s\S]*?(?:-->|$)/g, "")
    .replace(/<(script|style|iframe|object|svg|math|template)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, "")
    .replace(/<\/?[A-Za-z!][^>]*>/g, "")
    .replace(/[<>\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "");
}
