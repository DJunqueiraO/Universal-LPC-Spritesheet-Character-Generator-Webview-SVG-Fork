export async function downloadBlob(
  blob: Blob | Promise<Blob>,
  filename: string,
): Promise<void> {
  const file = await blob;
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.hidden = true;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
