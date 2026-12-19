import type { StaffRole } from '@trishul/shared';
import { createTexts } from '@trishul/ui';

interface Texts {
  login: string; loginText: string; email: string; password: string; logout: string;
  nav: string; overview: string; overviewText: string;
  address: string; currency: string; timezone: string; language: string; brandColor: string;
  languages: { de: string; en: string };
  roles: Record<StaffRole, string>;
}

export const useTexts = createTexts<Texts>({
  de: {
    login: 'Anmelden', loginText: 'Für Mitarbeitende', email: 'E-Mail', password: 'Passwort', logout: 'Abmelden',
    nav: 'Hauptmenü', overview: 'Restaurant',
    overviewText: 'So ist dein Restaurant eingerichtet. Speisekarte und Bestellungen folgen hier.',
    address: 'Adresse', currency: 'Währung', timezone: 'Zeitzone', language: 'Standardsprache für Gäste', brandColor: 'Markenfarbe',
    languages: { de: 'Deutsch', en: 'Englisch' },
    roles: { owner: 'Inhaber/in', manager: 'Leitung', cashier: 'Kasse', kitchen: 'Küche' },
  },
  en: {
    login: 'Log in', loginText: 'For staff', email: 'Email', password: 'Password', logout: 'Log out',
    nav: 'Main menu', overview: 'Restaurant',
    overviewText: 'This is how your restaurant is set up. The menu and orders will appear here next.',
    address: 'Address', currency: 'Currency', timezone: 'Time zone', language: 'Default language for guests', brandColor: 'Brand colour',
    languages: { de: 'German', en: 'English' },
    roles: { owner: 'Owner', manager: 'Manager', cashier: 'Cashier', kitchen: 'Kitchen' },
  },
});
