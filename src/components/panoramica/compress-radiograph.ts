export async function compressRadiograph(file: File): Promise<string> {
  const imageTypes = ["image/jpeg", "image/png", "image/webp"];
  if (!imageTypes.includes(file.type) && (file.type || !/\.(jpe?g|png|webp)$/i.test(file.name))) {
    throw new Error("Selecione uma radiografia JPG, PNG ou WebP.");
  }
  if (file.size > 30 * 1024 * 1024) throw new Error("Selecione uma imagem de até 30 MB.");

  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("O navegador não conseguiu abrir esta imagem.");
  });
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Não foi possível preparar a imagem no navegador.");

    for (const maximum of [1800, 1400, 1000]) {
      const scale = Math.min(1, maximum / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.fillStyle = "#111418";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      let url = canvas.toDataURL("image/webp", 0.82);
      if (!url.startsWith("data:image/webp")) url = canvas.toDataURL("image/jpeg", 0.82);
      if (url.length <= 700_000 && url.startsWith("data:image/")) return url;
    }
    throw new Error("Não foi possível reduzir o tamanho da radiografia.");
  } finally {
    bitmap.close();
  }
}
