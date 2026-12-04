import { Navigate, Route, Routes } from 'react-router-dom';
import { PanelLayout, PublicLayout, RequireRole } from './components/layouts';
import { EmptyState, LinkButton } from './components/ui';
import { Login, Register } from './pages/common/Auth';
// STUB: placeholder for Member 3's Medicine Search & Filter
import MedicineListStub from './pages/stubs/MedicineListStub';
// Member 4 - Md Didarul Islam Nayan: Pharmacy Verification & Reviews
import OwnerPharmacy from './pages/member4/OwnerPharmacy';
import AdminPharmacies from './pages/member4/AdminPharmacies';
import AdminVerifyPharmacy from './pages/member4/AdminVerifyPharmacy';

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

      {/* pharmacy owners */}
      <Route path="owner" element={<RequireRole roles={['owner']}><PanelLayout role="owner" /></RequireRole>}>
        {/* the owner dashboard needs other members' APIs; until it is added, owners land on their pharmacy profile */}
        <Route index element={<Navigate to="/owner/pharmacy" replace />} />
        <Route path="pharmacy" element={<OwnerPharmacy />} />
        <Route path="*" element={<NotFound />} />
      </Route>

      {/* administrators */}
      <Route path="admin" element={<RequireRole roles={['admin']}><PanelLayout role="admin" /></RequireRole>}>
        <Route index element={<AdminPharmacies />} />
        <Route path="pharmacies" element={<AdminPharmacies />} />
        <Route path="pharmacies/:id" element={<AdminVerifyPharmacy />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
