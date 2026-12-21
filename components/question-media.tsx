export function QuestionMedia({ url }: { url: string }) {
  if (/\.(mp4|webm|ogg)(?:\?|$)/i.test(url)) return <video src={url} controls preload="metadata" className="max-h-80 w-full rounded-lg" aria-label="Video pertanyaan" />;
  if (/\.(mp3|wav)(?:\?|$)/i.test(url)) return <audio src={url} controls preload="metadata" aria-label="Audio pertanyaan" />;
  if (/\.pdf(?:\?|$)/i.test(url)) return <a href={url} target="_blank" rel="noreferrer" className="text-sm font-semibold text-primary underline">Buka dokumen pendukung pertanyaan</a>;
  return <img src={url} alt="Media pertanyaan" className="max-h-80 rounded-lg object-contain" />;
}
