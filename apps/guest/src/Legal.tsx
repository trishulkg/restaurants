import { useTexts } from './texts.ts';

export function Legal({ title, text }: { title: string; text: string | null }) {
  const t = useTexts();
  return (
    <>
      <h1 className="text-3xl">{title}</h1>
      <p className="mt-5 max-w-[65ch] break-words whitespace-pre-line">{text ?? t.legalMissing}</p>
    </>
  );
}
