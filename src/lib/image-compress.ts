const MAX_SIDE = 1600;
const QUALITY = 0.82;
const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Redimensiona (máx. 1600px no maior lado) e comprime (JPEG ~0.82) no
 * cliente via canvas. Cobre JPEG/PNG/WebP nativamente no browser.
 *
 * shortcut: HEIC (fotos diretas do iPhone) não é decodificado por
 * <canvas>/<img> na maioria dos browsers sem uma lib dedicada (ex.
 * heic2any), que não está instalada. Para HEIC a função lança um erro
 * claro em vez de produzir um arquivo quebrado; upgrade: adicionar
 * heic2any se o caso real aparecer com frequência.
 */
export async function compressImage(file: File): Promise<File> {
  const isHeic =
    /\.hei[cf]$/i.test(file.name) ||
    file.type === "image/heic" ||
    file.type === "image/heif";
  if (isHeic) {
    throw new Error(
      'Fotos em HEIC (padrão do iPhone) não são suportadas aqui. Nas configurações da câmera do iPhone, mude o formato para "Mais compatível" (JPEG) e tente de novo.',
    );
  }

  if (!file.type.startsWith("image/")) return file;

  const bitmap = await loadBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.drawImage(bitmap, 0, 0, width, height);

  const outputType = file.type === "image/webp" ? "image/webp" : "image/jpeg";
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, outputType, QUALITY),
  );
  if (!blob) return file;
  if (blob.size > MAX_BYTES) {
    throw new Error(
      "A foto ainda ficou maior que 5 MB após comprimir. Tente uma foto menor.",
    );
  }

  const ext = outputType === "image/webp" ? "webp" : "jpg";
  const newName = file.name.replace(/\.[a-zA-Z0-9]+$/, "") + `.${ext}`;
  return new File([blob], newName, { type: outputType });
}

/**
 * Recorta `file` centralizado para a proporção `aspect` (largura/altura),
 * ex. 1 para quadrado, 16/9 para capa. Sem UI de arrastar/zoom — recorte
 * automático pelo centro da imagem.
 */
export async function cropToAspect(file: File, aspect: number): Promise<File> {
  const isHeic =
    /\.hei[cf]$/i.test(file.name) ||
    file.type === "image/heic" ||
    file.type === "image/heif";
  if (isHeic) {
    throw new Error(
      'Fotos em HEIC (padrão do iPhone) não são suportadas aqui. Nas configurações da câmera do iPhone, mude o formato para "Mais compatível" (JPEG) e tente de novo.',
    );
  }
  const bitmap = await loadBitmap(file);
  const srcW = bitmap.width;
  const srcH = bitmap.height;
  const srcAspect = srcW / srcH;

  let cropW = srcW;
  let cropH = srcH;
  if (srcAspect > aspect) {
    cropW = Math.round(srcH * aspect);
  } else {
    cropH = Math.round(srcW / aspect);
  }
  const offsetX = Math.round((srcW - cropW) / 2);
  const offsetY = Math.round((srcH - cropH) / 2);

  const canvas = document.createElement("canvas");
  canvas.width = cropW;
  canvas.height = cropH;
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.drawImage(bitmap, offsetX, offsetY, cropW, cropH, 0, 0, cropW, cropH);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", QUALITY),
  );
  if (!blob) return file;
  const newName = file.name.replace(/\.[a-zA-Z0-9]+$/, "") + ".jpg";
  return new File([blob], newName, { type: "image/jpeg" });
}

async function loadBitmap(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file);
    } catch {
      // cai para <img> abaixo
    }
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Não foi possível ler a imagem."));
    img.src = URL.createObjectURL(file);
  });
}
