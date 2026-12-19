import type { StaffRole } from '@trishul/shared';
import { createTexts } from '@trishul/ui';

const de = {
  login: 'Anmelden', loginText: 'Für Mitarbeitende', email: 'E-Mail', password: 'Passwort', logout: 'Abmelden', nav: 'Hauptmenü',
  orders: 'Bestellungen', history: 'Alle Bestellungen', menu: 'Speisekarte', tables: 'Tische', customers: 'Gäste', messages: 'Nachrichten', reports: 'Berichte', settings: 'Einstellungen', staff: 'Team',
  save: 'Speichern', saved: 'Gespeichert', cancel: 'Abbrechen', back: 'Zurück', remove: 'Löschen', reallyRemove: 'Wirklich löschen?', edit: 'Bearbeiten', name: 'Name', optional: 'freiwillig',
  table: (n: string) => `Tisch ${n}`, pickup: 'Abholung', retry: 'Noch einmal versuchen',
  roles: { owner: 'Inhaber/in', manager: 'Leitung', cashier: 'Kasse', kitchen: 'Küche' } as Record<StaffRole, string>,
};
const en: typeof de = {
  login: 'Log in', loginText: 'For staff', email: 'Email', password: 'Password', logout: 'Log out', nav: 'Main menu',
  orders: 'Orders', history: 'All orders', menu: 'Menu', tables: 'Tables', customers: 'Guests', messages: 'Messages', reports: 'Reports', settings: 'Settings', staff: 'Team',
  save: 'Save', saved: 'Saved', cancel: 'Cancel', back: 'Back', remove: 'Delete', reallyRemove: 'Really delete?', edit: 'Edit', name: 'Name', optional: 'optional',
  table: (n) => `Table ${n}`, pickup: 'Pickup', retry: 'Try again',
  roles: { owner: 'Owner', manager: 'Manager', cashier: 'Cashier', kitchen: 'Kitchen' },
};
export const useTexts = createTexts({ de, en });
