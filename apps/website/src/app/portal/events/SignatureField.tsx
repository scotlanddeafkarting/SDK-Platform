'use client';
import { useEffect, useRef, useState } from 'react';

/** Sign-on-screen box. Puts the signature (PNG) into a hidden form field with this name. */
export function SignatureField({ name, label }: { name: string; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [value, setValue] = useState('');
  useEffect(() => {
    const c = ref.current!.getContext('2d')!;
    c.fillStyle = '#fff';
    c.fillRect(0, 0, 900, 240);
    c.lineWidth = 3;
    c.lineCap = 'round';
    c.strokeStyle = '#0f172a';
  }, []);
  const pos = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 900, ((e.clientY - r.top) / r.height) * 240] as const;
  };
  const clear = () => {
    const c = ref.current!.getContext('2d')!;
    c.fillStyle = '#fff';
    c.fillRect(0, 0, 900, 240);
    setValue('');
  };
  return (
    <div className="mt-2">
      <p className="text-sm font-semibold">{label}</p>
      <canvas
        ref={ref}
        width={900}
        height={240}
        aria-label="Signature box: sign with your finger or mouse"
        className="mt-1 h-36 w-full touch-none rounded-lg border-2 border-dashed border-[#58b7ff] bg-white"
        onPointerDown={(e) => {
          drawing.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          const c = ref.current!.getContext('2d')!;
          const [x, y] = pos(e);
          c.beginPath();
          c.moveTo(x, y);
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const c = ref.current!.getContext('2d')!;
          const [x, y] = pos(e);
          c.lineTo(x, y);
          c.stroke();
        }}
        onPointerUp={() => {
          drawing.current = false;
          setValue(ref.current!.toDataURL('image/png'));
        }}
      />
      <input type="hidden" name={name} value={value} />
      <div className="mt-2 flex items-center gap-3">
        <button type="button" onClick={clear} className="h-9 rounded-md border px-3 text-sm font-semibold">
          Clear
        </button>
        <span className={`text-sm font-semibold ${value ? 'text-emerald-700' : 'text-slate-500'}`}>{value ? '✓ Signed' : 'Not signed yet'}</span>
      </div>
    </div>
  );
}
