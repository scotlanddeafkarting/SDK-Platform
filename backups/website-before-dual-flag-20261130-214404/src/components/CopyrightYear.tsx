'use client';
import { useEffect, useState } from 'react';

/** Copyright year that updates itself each year (rendered on the server, refreshed in the browser). */
export function CopyrightYear() {
  const [year, setYear] = useState(() => new Date().getFullYear());
  useEffect(() => setYear(new Date().getFullYear()), []);
  return <span suppressHydrationWarning>{year}</span>;
}
