function createCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("O navegador não conseguiu preparar a imagem.");
  return { canvas, context };
}

export async function prepareLocalImage(file: File, usage: "photo" | "piece"): Promise<string> {
  const isPiece = usage === "piece";
  const valid = isPiece
    ? file.type === "image/png" || (!file.type && /\.png$/i.test(file.name))
    : ["image/jpeg", "image/png", "image/webp"].includes(file.type) || (!file.type && /\.(?:jpe?g|png|webp)$/i.test(file.name));
  if (!valid) throw new Error(isPiece ? "Selecione um PNG com fundo transparente." : "Selecione uma foto JPG, PNG ou WebP.");
  if (file.size > 25 * 1024 * 1024) throw new Error("Selecione uma imagem de até 25 MB.");

  const bitmap = await createImageBitmap(file).catch(() => { throw new Error("O navegador não conseguiu abrir a imagem."); });
  try {
    for (const limit of isPiece ? [480, 350, 260] : [1200, 950, 760, 560]) {
      const scale = Math.min(1, limit / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const { canvas, context } = createCanvas(width, height);
      context.drawImage(bitmap, 0, 0, width, height);
      if (!isPiece) {
        const webp = canvas.toDataURL("image/webp", 0.78);
        const encoded = webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/jpeg", 0.78);
        if (encoded.length <= 190_000) return encoded;
        continue;
      }
      const pixels = context.getImageData(0, 0, width, height);
      let left = width, right = -1, top = height, bottom = -1, transparent = false;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const alpha = pixels.data[(y * width + x) * 4 + 3];
          if (alpha === 0) transparent = true;
          if (alpha <= 8) continue;
          left = Math.min(left, x); right = Math.max(right, x);
          top = Math.min(top, y); bottom = Math.max(bottom, y);
        }
      }
      if (!transparent || right < left) throw new Error("Use um PNG com uma peça visível sobre fundo transparente.");
      const trimmed = createCanvas(right - left + 1, bottom - top + 1);
      trimmed.context.putImageData(pixels, -left, -top);
      const encoded = trimmed.canvas.toDataURL("image/png");
      if (encoded.length <= 300_000) return encoded;
    }
    throw new Error("A imagem é grande demais para o armazenamento do protótipo. Use um arquivo menor.");
  } finally {
    bitmap.close();
  }
}
