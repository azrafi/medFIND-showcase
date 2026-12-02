import { Route, Routes } from 'react-router-dom';
import { PublicLayout } from './components/layouts';
import { EmptyState, LinkButton } from './components/ui';
import { Login, Register } from './pages/common/Auth';
// Member 3 - Abdullah Al Muqit: Medicine Search & Filter
import Home from './pages/member3/Home';
import SearchResults from './pages/member3/SearchResults';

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
        <Route index element={<Home />} />
        <Route path="medicines" element={<SearchResults />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
