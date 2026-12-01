import { Route, Routes } from 'react-router-dom';
import { PublicLayout } from './components/layouts';
import { EmptyState, LinkButton } from './components/ui';
import { Login, Register } from './pages/common/Auth';
// STUB: placeholder for Member 3's Medicine Search & Filter
import MedicineListStub from './pages/stubs/MedicineListStub';

function NotFound() {
  return <EmptyState icon="🧭" title="Page not found" actions={<LinkButton to="/">Go home</LinkButton>}>The page you opened does not exist.</EmptyState>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />

      {/* patients and visitors */}
      <Route element={<PublicLayout />}>
        <Route index element={<MedicineListStub />} />
        <Route path="medicines" element={<MedicineListStub />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
