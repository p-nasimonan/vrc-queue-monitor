import { Routes, Route } from "react-router-dom";
import { HomePage } from "./routes/HomePage";
import { TablePage } from "./routes/TablePage";
import { InstancePage } from "./routes/InstancePage";
import { NotFoundPage } from "./routes/NotFoundPage";

export function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/table" element={<TablePage />} />
      <Route path="/instance/:id" element={<InstancePage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
