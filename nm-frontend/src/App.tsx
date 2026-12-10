import { RequestLayerLookupPage } from "@/pages/RequestLayerLookupPage";
import { Layout } from "@/components/Layout";
import { AnalyticsPage } from "@/pages/AnalyticsPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { EventCategoriesPage } from "@/pages/EventCategoriesPage";
import { EventDetailPage } from "@/pages/EventDetailPage";
import { EventsPage } from "@/pages/EventsPage";
import { EventTypesPage } from "@/pages/EventTypesPage";
import { HealthPage } from "@/pages/HealthPage";
import { BrowserRouter, Route, Routes } from "react-router-dom";

export function App() {
  return (
    <BrowserRouter
      future={{
        v7_startTransition: true,
        v7_relativeSplatPath: true,
      }}
    >
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/events" element={<EventsPage />} />
          <Route path="/events/:id" element={<EventDetailPage />} />
          <Route path="/event-types" element={<EventTypesPage />} />
          <Route path="/event-categories" element={<EventCategoriesPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/assessments/lookup" element={<RequestLayerLookupPage />} />
          <Route path="/health" element={<HealthPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
