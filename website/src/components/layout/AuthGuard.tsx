'use client';

import React, { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAdminAuth } from '@/context/AuthContext';
import { preloadAdminData } from '@/lib/firestoreService';
import { getSafeReturnPath } from '@/lib/navigation';

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, isLoading } = useAdminAuth();
  const [isAppDataReady, setIsAppDataReady] = useState(false);

  const isLoginPage = pathname === '/login';

  useEffect(() => {
    if (isLoading) return;

    if (!isAuthenticated && !isLoginPage) {
      const currentPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      const returnPath = getSafeReturnPath(currentPath) || '/';
      router.replace(`/login?next=${encodeURIComponent(returnPath)}`);
    } else if (isAuthenticated && isLoginPage) {
      const returnPath = getSafeReturnPath(new URLSearchParams(window.location.search).get('next'));
      router.replace(returnPath || '/');
    }
  }, [isAuthenticated, isLoading, isLoginPage, router]);

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated || isLoginPage) {
      setIsAppDataReady(true);
      return;
    }

    let isCurrent = true;
    setIsAppDataReady(false);
    void preloadAdminData()
      .catch((error) => console.error('Error preloading workspace data:', error))
      .finally(() => {
        if (isCurrent) setIsAppDataReady(true);
      });

    return () => {
      isCurrent = false;
    };
  }, [isAuthenticated, isLoading, isLoginPage]);

  if (isLoading || (isAuthenticated && !isLoginPage && !isAppDataReady)) {
    return (
      <div className="flex min-h-screen bg-[#f8faf9]" aria-busy="true">
        <aside aria-hidden="true" className="hidden w-60 shrink-0 border-r border-slate-200 bg-white p-5 md:block">
          <div className="mb-10 flex items-center gap-3">
            <div className="h-8 w-8 animate-pulse rounded-lg bg-emerald-100 motion-reduce:animate-none" />
            <div className="space-y-2">
              <div className="h-3 w-24 animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
              <div className="h-2 w-16 animate-pulse rounded bg-slate-100 motion-reduce:animate-none" />
            </div>
          </div>
          <div className="space-y-3" aria-hidden="true">
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="h-9 animate-pulse rounded-lg bg-slate-100 motion-reduce:animate-none" />
            ))}
          </div>
        </aside>

        <main className="min-w-0 flex-1" aria-label="Loading workspace">
          <div className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-6">
            <div className="h-5 w-32 animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
            <div className="h-8 w-24 animate-pulse rounded-lg bg-slate-100 motion-reduce:animate-none" />
          </div>
          <div className="max-w-7xl space-y-6 p-6" aria-hidden="true">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[0, 1, 2, 3].map((item) => (
                <div key={item} className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white motion-reduce:animate-none" />
              ))}
            </div>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white motion-reduce:animate-none lg:col-span-7" />
              <div className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white motion-reduce:animate-none lg:col-span-5" />
            </div>
          </div>
          <span role="status" className="sr-only">Loading workspace data…</span>
        </main>
      </div>
    );
  }

  if (!isAuthenticated && !isLoginPage) {
    return null;
  }

  return <>{children}</>;
}
