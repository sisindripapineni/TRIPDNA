import React, { useState, useEffect } from 'react';
import API from '../services/api';
import { useLocalization } from '../context/LocalizationContext';
import DataStateBadge, { DataStatePanel } from '../components/DataStateBadge';
import PageTransition from '../components/PageTransition';
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from 'chart.js';
import { Doughnut } from 'react-chartjs-2';
import {
  DollarSign, Plane, Hotel, Utensils, ShoppingBag, Compass, AlertCircle, CheckCircle2
} from 'lucide-react';

ChartJS.register(ArcElement, Tooltip, Legend);

const BudgetPlannerPage = () => {
  const { prefs, ratesData, convertAmount, formatMoney } = useLocalization();

  // Store baseline target budget in USD internally so regional currency switches convert accurately
  const [usdBudget, setUsdBudget] = useState(2000);
  const [numPeople, setNumPeople] = useState(2);
  const [destination,setDestination]=useState('Munnar');
  const [catalog,setCatalog]=useState([]);
  useEffect(()=>{API.get('/destinations?limit=100&sort_by=india_first').then(r=>setCatalog(r.data.destinations||[])).catch(()=>{})},[]);
  const [numDays, setNumDays] = useState(5);
  const [transportMode, setTransportMode] = useState('Flight');
  const [hotelCategory, setHotelCategory] = useState('Standard');
  const [foodPref, setFoodPref] = useState('Mid-Range Diners');
  const [calculation, setCalculation] = useState(null);
  const [errorState, setErrorState] = useState(false);

  useEffect(() => {
    calculateBudget();
  }, [usdBudget, numPeople, numDays, transportMode, hotelCategory, foodPref,destination]);

  const calculateBudget = async () => {
    setErrorState(false);
    try {
      const res = await API.post('/budget/calculate', {
        budget: usdBudget,
        destination,
        num_people: numPeople,
        num_days: numDays,
        transport_mode: transportMode,
        hotel_category: hotelCategory,
        food_pref: foodPref,
      });
      setCalculation(res.data);
    } catch (e) {
      console.error(e);
      setErrorState(true);
    }
  };

  const activeConv = convertAmount(usdBudget, 'USD');
  const displayedBudgetInput = Math.round(activeConv.value ?? usdBudget);

  const handleLocalizedBudgetInput = (rawVal) => {
    const num = parseFloat(rawVal) || 0;
    if (!activeConv.unavailable && activeConv.rate && activeConv.rate > 0) {
      setUsdBudget(num / activeConv.rate);
    } else {
      setUsdBudget(num);
    }
  };

  const pieData = calculation
    ? {
        labels: ['Transport', 'Hotel', 'Food', 'Activities', 'Shopping'],
        datasets: [
          {
            data: [
              calculation.breakdown.transport_cost,
              calculation.breakdown.hotel_cost,
              calculation.breakdown.food_cost,
              calculation.breakdown.activity_cost,
              calculation.breakdown.shopping_cost,
            ],
            backgroundColor: ['#142D27', '#C7754E', '#CBB89E', '#3D6B5F', '#8C5E49'],
            borderColor: '#F6F3EB',
            borderWidth: 2,
          },
        ],
      }
    : null;

  const lineItems = calculation
    ? [
        { label: 'Transport', cost: calculation.breakdown.transport_cost, pct: calculation.percentages.Transport, icon: Plane },
        { label: 'Accommodation', cost: calculation.breakdown.hotel_cost, pct: calculation.percentages.Hotel, icon: Hotel },
        { label: 'Dining', cost: calculation.breakdown.food_cost, pct: calculation.percentages.Food, icon: Utensils },
        { label: 'Activities', cost: calculation.breakdown.activity_cost, pct: calculation.percentages.Activities, icon: Compass },
        { label: 'Shopping & Misc', cost: calculation.breakdown.shopping_cost, pct: calculation.percentages.Shopping, icon: ShoppingBag },
      ]
    : [];

  const fxSourceLabel =
    prefs.currency === 'AED'
      ? ratesData.aed_reference?.source || 'CBUAE Fixed USD Peg (3.6725)'
      : ratesData.source;

  return (
    <PageTransition className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#CBB89E]/45 dark:border-[#CBB89E]/15 pb-5">
        <div className="space-y-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C7754E]">
            Trip Financial Planner
          </span>
          <h1 className="font-editorial text-4xl sm:text-5xl font-semibold leading-tight text-[#171A18] dark:text-[#F6F3EB]">
            Interactive Budget Planner
          </h1>
          <p className="text-xs sm:text-sm text-[#48504B] dark:text-[#CBB89E]">
            Estimate itemized travel costs in {activeConv.currency} ({prefs.country}) with real currency conversion.
          </p>
        </div>
        <DataStateBadge state={errorState ? 'unavailable' : 'estimated'} label={errorState ? 'Unavailable' : 'Estimated Breakdown'} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-4 editorial-panel p-6 rounded-3xl space-y-5">
          <h2 className="font-editorial text-2xl font-semibold flex items-center gap-2">
            <DollarSign className="w-5 h-5 text-[#C7754E]" /> Trip Parameters
          </h2>

          <div className="space-y-4 text-xs"><label className="block space-y-1">Destination (catalog cost estimate)<select className="w-full editorial-input rounded-xl px-3 py-2" value={destination} onChange={e=>setDestination(e.target.value)}><option value="">Generic estimate</option>{!catalog.some(d=>d.name==='Munnar')&&<option>Munnar</option>}{catalog.map(d=><option key={d.id}>{d.name}</option>)}</select></label><p className="text-xs opacity-70">{calculation?.source||'Planning estimate'}; transport is a generic allowance, not a quoted fare.</p>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1.5">
                Target Budget ({activeConv.currency})
              </label>
              <input
                type="number"
                value={displayedBudgetInput}
                onChange={(e) => handleLocalizedBudgetInput(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl editorial-input font-semibold text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1.5">
                  Travelers
                </label>
                <input
                  type="number"
                  min="1"
                  value={numPeople}
                  onChange={(e) => setNumPeople(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  className="w-full px-3 py-2.5 rounded-xl editorial-input text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1.5">
                  Days
                </label>
                <input
                  type="number"
                  min="1"
                  value={numDays}
                  onChange={(e) => setNumDays(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  className="w-full px-3 py-2.5 rounded-xl editorial-input text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1.5">
                Transport Mode
              </label>
              <select
                value={transportMode}
                onChange={(e) => setTransportMode(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl editorial-input text-xs font-medium"
              >
                <option value="Flight">Flight ({formatMoney(250, 'USD')} / person)</option>
                <option value="Train">Train ({formatMoney(120, 'USD')} / person)</option>
                <option value="Car">Car / Coach ({formatMoney(80, 'USD')} / person)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1.5">
                Accommodation Tier
              </label>
              <select
                value={hotelCategory}
                onChange={(e) => setHotelCategory(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl editorial-input text-xs font-medium"
              >
                <option value="Budget">Budget Stay ({formatMoney(45, 'USD')} / night)</option>
                <option value="Standard">Boutique Standard ({formatMoney(90, 'USD')} / night)</option>
                <option value="Luxury">Luxury Resort ({formatMoney(180, 'USD')} / night)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E] mb-1.5">
                Dining Preference
              </label>
              <select
                value={foodPref}
                onChange={(e) => setFoodPref(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl editorial-input text-xs font-medium"
              >
                <option value="Local Eateries">Local Eateries ({formatMoney(20, 'USD')} / person / day)</option>
                <option value="Mid-Range Diners">Mid-Range Diners ({formatMoney(40, 'USD')} / person / day)</option>
                <option value="Fine Dining">Fine Dining ({formatMoney(70, 'USD')} / person / day)</option>
              </select>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#EFEAE0]/80 dark:bg-[#142D27]/70 text-[11px] text-[#48504B] dark:text-[#CBB89E] space-y-0.5">
            <div className="font-semibold">FX Source: {fxSourceLabel}</div>
            {ratesData.effective_date && (
              <div>Effective Date: {ratesData.effective_date} • Base: USD</div>
            )}
          </div>
        </div>

        <div className="lg:col-span-8">
          {errorState ? (
            <DataStatePanel
              state="unavailable"
              title="Budget service unavailable"
              message="Could not calculate trip expenses right now."
            />
          ) : (
            <div className="editorial-panel p-6 sm:p-8 rounded-3xl space-y-6 h-full flex flex-col justify-between">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-5 border-b border-[#CBB89E]/40 dark:border-[#CBB89E]/15">
                <div>
                  <h2 className="font-editorial text-2xl sm:text-3xl font-semibold">
                    Estimated Expense Allocation
                  </h2>
                  <p className="text-xs text-[#48504B] dark:text-[#CBB89E] mt-1">
                    Total Estimated Cost:{' '}
                    <strong className="text-[#142D27] dark:text-[#F6F3EB] text-sm">
                      {calculation ? formatMoney(calculation.breakdown.total_cost, 'USD') : '—'}
                    </strong>
                    {calculation && prefs.currency !== 'USD' && (
                      <span className="ml-2 text-[11px] opacity-75">
                        (Base: ${Math.round(calculation.breakdown.total_cost)} USD)
                      </span>
                    )}
                  </p>
                </div>

                {calculation && (
                  <div
                    className={`px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-2 border ${
                      calculation.breakdown.is_over_budget
                        ? 'bg-[#C7754E]/15 border-[#C7754E] text-[#9A4E2B] dark:text-[#E69F7D]'
                        : 'bg-[#142D27] border-[#142D27] text-[#F6F3EB]'
                    }`}
                  >
                    {calculation.breakdown.is_over_budget ? (
                      <AlertCircle className="w-4 h-4" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-[#CBB89E]" />
                    )}
                    Remaining: {formatMoney(calculation.breakdown.remaining_budget, 'USD')}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
                <div className="space-y-2.5 text-xs">
                  {lineItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.label}
                        className="flex justify-between items-center p-3.5 rounded-2xl bg-[#F6F3EB] dark:bg-[#171A18] border border-[#CBB89E]/40 dark:border-[#CBB89E]/15"
                      >
                        <span className="flex items-center gap-2.5 font-semibold">
                          <Icon className="w-4 h-4 text-[#C7754E]" /> {item.label}
                        </span>
                        <span className="font-bold">
                          {formatMoney(item.cost, 'USD')}{' '}
                          <span className="text-[#6C746F] dark:text-[#CBB89E] font-normal">
                            ({item.pct}%)
                          </span>
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="w-60 h-60 mx-auto">
                  {pieData && (
                    <Doughnut
                      data={pieData}
                      options={{
                        cutout: '64%',
                        plugins: { legend: { display: false } },
                      }}
                    />
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </PageTransition>
  );
};

export default BudgetPlannerPage;
