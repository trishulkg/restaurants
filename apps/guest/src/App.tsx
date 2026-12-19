import { LanguageSwitch, useRestaurant } from '@trishul/ui';
import { Navigate, Route, Routes } from 'react-router';
import { Home } from './Home.tsx';
import { Login } from './Login.tsx';

export function App() {
  const restaurant = useRestaurant();
  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col bg-deep px-3 pb-3 sm:px-6 sm:pb-6">
      <div className="flex justify-end pt-1"><LanguageSwitch /></div>
      <header className="px-2 pt-2 pb-7 text-center text-white">
        {restaurant.logoUrl && <img src={restaurant.logoUrl} alt="" className="mx-auto mb-4 h-16 w-auto" />}
        <p className="font-display text-5xl leading-none text-balance break-words hyphens-auto sm:text-6xl">{restaurant.name}</p>
        <p className="mt-3 text-on-deep-soft">{restaurant.street}, {restaurant.postalCode} {restaurant.city}</p>
      </header>
      <main className="sheet flex grow flex-col px-5 py-9 sm:px-10 sm:py-12">
        <Routes>
          <Route index element={<Home />} />
          <Route path="login" element={<Login />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}
