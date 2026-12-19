export function fields(payload: string): Map<string, string> {
  const bytes = new TextEncoder().encode(payload);
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const result = new Map<string, string>();
  let offset = 0;
  while (offset < bytes.length) {
    const header = decoder.decode(bytes.slice(offset, offset + 4));
    if (!/^\d{4}$/.test(header)) throw new Error("Invalid TLV header");
    const id = header.slice(0, 2),
      length = Number(header.slice(2));
    if (result.has(id) || offset + 4 + length > bytes.length)
      throw new Error("Invalid TLV field");
    result.set(
      id,
      decoder.decode(bytes.slice(offset + 4, offset + 4 + length)),
    );
    offset += 4 + length;
  }
  return result;
}
