'use client';
import { Button } from '@/components/ui/button';
export default function ErrorPage({ reset }: { reset: () => void }) { return <div className="space-y-4 p-8"><h1 className="text-xl font-bold">Data belum dapat dimuat</h1><p className="text-sm text-muted-foreground">Silakan coba kembali. Data demo dapat direset ketika instance Vercel berganti.</p><Button onClick={reset}>Coba lagi</Button></div>; }
