import { Route, Routes } from 'react-router-dom';
import { PublicLayout, RequireRole } from './components/layouts';
import { EmptyState, LinkButton } from './components/ui';
import { Login, Register } from './pages/common/Auth';
// Member 2 - Abdullah Al Zahur Rafi: Medicine Details & Reservation Request
import MedicineDetails from './pages/member2/MedicineDetails';
import ReservationForm from './pages/member2/ReservationForm';
import RequestSubmitted from './pages/member2/RequestSubmitted';
// STUB: placeholder for Member 3's Medicine Search & Filter
import MedicineListStub from './pages/stubs/MedicineListStub';

const patient = (el) => <RequireRole roles={['patient']}>{el}</RequireRole>;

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
        <Route path="medicines/:id" element={<MedicineDetails />} />
        <Route path="medicines/:id/reserve/:pharmacyId" element={patient(<ReservationForm />)} />
        <Route path="reservations/:id/submitted" element={patient(<RequestSubmitted />)} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
