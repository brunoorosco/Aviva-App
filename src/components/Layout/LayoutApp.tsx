import React from 'react'
import { SidebarProvider, SidebarTrigger } from '../ui/sidebar'
import { AppSidebar } from '../Sidebar/AppSidebar'
import { useTheme } from '@/hooks/useTheme'

export default function LayoutApp({ children }: { children: React.ReactNode }) {
  const { isDark } = useTheme()

  return (
    <SidebarProvider>
      <AppSidebar />

      <main className="relative min-h-svh w-full">
        <header className="sticky top-0 z-40 flex h-14 shrink-0 items-center border-b bg-background px-2 md:hidden">
          <SidebarTrigger />
          <img
            src={isDark ? "/logo-laranja.png" : "/logo-preto.png"}
            width={90}
            className="mx-auto"
            alt="Aviva"
          />
        </header>

        <div className="app-mobile-content">{children}</div>
      </main>
    </SidebarProvider>
  )
}
