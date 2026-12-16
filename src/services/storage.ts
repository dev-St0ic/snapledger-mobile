import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_SETTINGS, INITIAL_EXPENSES } from '../data/samples';
import { AppSettings, Expense } from '../types/expense';

const EXPENSES_KEY = '@snapledger/expenses/v1';
const SETTINGS_KEY = '@snapledger/settings/v1';

export async function loadExpenses(): Promise<Expense[]> {
  try {
    const raw = await AsyncStorage.getItem(EXPENSES_KEY);
    if (!raw) {
      await AsyncStorage.setItem(EXPENSES_KEY, JSON.stringify(INITIAL_EXPENSES));
      return INITIAL_EXPENSES;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : INITIAL_EXPENSES;
  } catch {
    return INITIAL_EXPENSES;
  }
}

export async function saveExpenses(expenses: Expense[]): Promise<void> {
  try {
    await AsyncStorage.setItem(EXPENSES_KEY, JSON.stringify(expenses));
  } catch {
    // Non-fatal storage error
  }
}

export async function loadSettings(): Promise<AppSettings> {
  try {
    const raw = await AsyncStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const saved = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      n8nBaseUrl: saved.n8nBaseUrl?.trim() || DEFAULT_SETTINGS.n8nBaseUrl,
      employeeEmail:
        saved.employeeEmail && saved.employeeEmail !== 'jerald@snapledger.demo'
          ? saved.employeeEmail
          : DEFAULT_SETTINGS.employeeEmail,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  try {
    await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Non-fatal storage error
  }
}

export async function resetDemoData(): Promise<Expense[]> {
  await saveExpenses(INITIAL_EXPENSES);
  return INITIAL_EXPENSES;
}
