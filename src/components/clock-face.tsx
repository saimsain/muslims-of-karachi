/**
 * One face of the wall board of clocks found in Karachi's mosques, set to its jamaat time.
 * With no time known the face has no hands, which is how a missing time should look.
 */
export function ClockFace({ minutes, next = false, size = 84 }: { minutes: number | null; next?: boolean; size?: number }) {
  const hand = (deg: number, len: number, w: number) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return <line x1="50" y1="50" x2={(50 + Math.cos(a) * len).toFixed(2)} y2={(50 + Math.sin(a) * len).toFixed(2)} stroke="#13203a" strokeWidth={w} strokeLinecap="round" />;
  };
  const known = minutes !== null;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" className="max-w-full">
      <circle cx="50" cy="50" r="46" fill={known ? "#fff" : "#2b4fa5"} stroke={next ? "#f0b429" : known ? "#b9cbea" : "#6d8bd0"} strokeWidth={next ? 7 : 3} strokeDasharray={known ? undefined : "4 5"} />
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i * Math.PI) / 6, r1 = i % 3 ? 36.5 : 33;
        return <line key={i} x1={(50 + Math.sin(a) * r1).toFixed(2)} y1={(50 - Math.cos(a) * r1).toFixed(2)} x2={(50 + Math.sin(a) * 40).toFixed(2)} y2={(50 - Math.cos(a) * 40).toFixed(2)} stroke={known ? "#1c3f94" : "#8ba4dc"} strokeWidth={i % 3 ? 1.6 : 3} />;
      })}
      {known && <>{hand((minutes % 720) / 2, 20, 5)}{hand((minutes % 60) * 6, 30, 3)}<circle cx="50" cy="50" r="3.6" fill="#13203a" /></>}
    </svg>
  );
}
