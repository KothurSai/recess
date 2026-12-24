/** Turn an SVG that's already on the page into an image a canvas can draw. */
export async function svgImage(el: SVGSVGElement, size = 600, box?: string): Promise<HTMLImageElement> {
  const copy = el.cloneNode(true) as SVGSVGElement;
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  if (box) copy.setAttribute('viewBox', box);
  copy.setAttribute('width', String(size));
  copy.setAttribute('height', String(size));
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  await img.decode();
  return img;
}

/** Hand a finished canvas to the phone's share sheet, or save it as a file. */
export async function sharePicture(c: HTMLCanvasElement, name: string, title: string, text?: string, url?: string): Promise<'shared' | 'saved' | 'cancelled'> {
  const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no image'))), 'image/png'));
  const file = new File([blob], name, { type: 'image/png' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title, ...(text ? { text: url ? `${text} ${url}` : text } : {}) });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
    }
  }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: file.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return 'saved';
}
