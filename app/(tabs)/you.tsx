import { router } from 'expo-router';
import { You } from '../../src/screens/You';

export default function YouRoute() {
  return <You onOpenSettings={() => router.push('/settings')} />;
}
