// Any link the app cannot open — a feature that was retired (challenges,
// family), an old push or email, a mistyped URL — goes Home instead of Expo's
// stock "This screen doesn't exist" page, which also ignored the app's theme.
// The route guard in app/_layout.tsx still decides where a signed-out person lands.
import { Redirect } from 'expo-router';

export default function NotFoundScreen() {
  return <Redirect href="/" />;
}
