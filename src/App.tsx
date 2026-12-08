import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Header } from "@/components/Header";
import { GamesListPage } from "@/pages/GamesListPage";
import { MatchPage } from "@/pages/MatchPage";

export function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-background text-foreground flex flex-col">
        <Header />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Routes>
            <Route path="/" element={<GamesListPage />} />
            <Route path="/match/:matchId" element={<MatchPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}

export default App;
