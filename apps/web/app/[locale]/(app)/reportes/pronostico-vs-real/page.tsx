import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import { ForecastVsActualPage } from '../../../../../src/ui/forecasts/ForecastVsActualPage';

export default function Page({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale(use(params).locale);
  return <ForecastVsActualPage />;
}
