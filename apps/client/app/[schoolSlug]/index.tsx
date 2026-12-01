import { Redirect, useLocalSearchParams } from 'expo-router';

export default function SchoolEntryScreen() {
  const { schoolSlug } = useLocalSearchParams<{ schoolSlug: string }>();

  return (
    <Redirect
      href={{
        pathname: '/[schoolSlug]/login',
        params: { schoolSlug },
      }}
    />
  );
}
