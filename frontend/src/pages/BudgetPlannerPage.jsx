import React, { useState, useEffect } from 'react';
import API from '../services/api';
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from 'chart.js';
import { Pie, Doughnut } from 'react-chartjs-2';
import { DollarSign, Users, Calendar, Plane, Hotel, Utensils, ShoppingBag, Compass, AlertCircle, CheckCircle2 } from 'lucide-react';

ChartJS.register(ArcElement, Tooltip, Legend);

const BudgetPlannerPage = () => {
  const [budget, setBudget] = useState(2000);
  const [numPeople, setNumPeople] = useState(2);
  const [numDays, setNumDays] = useState(5);
  const [transportMode, setTransportMode] = useState('Flight');
  const [hotelCategory, setHotelCategory] = useState('Standard');
  const [foodPref, setFoodPref] = useState('Mid-Range Diners');

  const [calculation, setCalculation] = useState(null);

  useEffect(() => {
    calculateBudget();
  }, [budget, numPeople, numDays, transportMode, hotelCategory, foodPref]);

  const calculateBudget = async () => {
    try {
      const res = await API.post('/budget/calculate', {
        budget,
        num_people: numPeople,
        num_days: numDays,
        transport_mode: transportMode,
        hotel_category: hotelCategory,
        food_pref: foodPref
      });
      setCalculation(res.data);
    } catch (e) {
      console.error(e);
    }
  };

  const pieData = {
    labels: ['Transport', 'Hotel', 'Food', 'Activities', 'Shopping'],
    datasets: [
      {
        data: calculation ? [
          calculation.breakdown.transport_cost,
          calculation.breakdown.hotel_cost,
          calculation.breakdown.food_cost,
          calculation.breakdown.activity_cost,
          calculation.breakdown.shopping_cost
        ] : [300, 500, 400, 200, 150],
        backgroundColor: ['#3B82F6', '#7C3AED', '#10B981', '#F59E0B', '#EC4899'],
        borderColor: '#0F172A',
        borderWidth: 2,
      },
    ],
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      
      <div className="text-center space-y-2">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-white">Interactive Budget Planner</h1>
        <p className="text-xs sm:text-sm text-slate-400">Calculate itemized travel costs and optimize your remaining budget.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Inputs Form */}
        <div className="glass-panel p-6 rounded-3xl border border-slate-700/80 space-y-6">
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <DollarSign className="w-5 h-5 text-emerald-400" /> Trip Parameters
          </h3>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Total Budget ($): {budget}</label>
              <input
                type="number"
                value={budget}
                onChange={(e) => setBudget(parseFloat(e.target.value) || 0)}
                className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 font-bold focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase mb-1">People</label>
                <input
                  type="number"
                  min="1"
                  value={numPeople}
                  onChange={(e) => setNumPeople(parseInt(e.target.value) || 1)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-sm focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Days</label>
                <input
                  type="number"
                  min="1"
                  value={numDays}
                  onChange={(e) => setNumDays(parseInt(e.target.value) || 1)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-sm focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Transport Mode</label>
              <select
                value={transportMode}
                onChange={(e) => setTransportMode(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none"
              >
                <option value="Flight">Flight ($250/person)</option>
                <option value="Train">Train ($120/person)</option>
                <option value="Car">Car / Bus ($80/person)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Hotel Tier</label>
              <select
                value={hotelCategory}
                onChange={(e) => setHotelCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none"
              >
                <option value="Budget">Budget Hostels ($45/night)</option>
                <option value="Standard">Standard Hotel ($90/night)</option>
                <option value="Luxury">Luxury Resort ($180/night)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase mb-1">Food Preference</label>
              <select
                value={foodPref}
                onChange={(e) => setFoodPref(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none"
              >
                <option value="Local Eateries">Local Eateries ($20/person/day)</option>
                <option value="Mid-Range Diners">Mid-Range Diners ($40/person/day)</option>
                <option value="Fine Dining">Fine Dining ($70/person/day)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Results & Pie Chart */}
        <div className="lg:col-span-2 glass-panel p-6 rounded-3xl border border-slate-700/80 space-y-6 flex flex-col justify-between">
          
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-slate-800">
            <div>
              <h3 className="text-xl font-bold text-white">Itemized Expense Breakdown</h3>
              <p className="text-xs text-slate-400">Total Estimated Cost: <span className="font-extrabold text-indigo-400">${calculation?.breakdown.total_cost || 0}</span></p>
            </div>

            {calculation && (
              <div className={`px-4 py-2 rounded-2xl text-xs font-bold flex items-center gap-1.5 border ${
                calculation.breakdown.is_over_budget
                  ? 'bg-rose-950/80 border-rose-600 text-rose-300'
                  : 'bg-emerald-950/80 border-emerald-600 text-emerald-300'
              }`}>
                {calculation.breakdown.is_over_budget ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
                Remaining: ${calculation.breakdown.remaining_budget}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
            
            {/* Breakdown Cards */}
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between items-center p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                <span className="flex items-center gap-2 font-semibold text-slate-200"><Plane className="w-4 h-4 text-blue-400" /> Transport</span>
                <span className="font-bold text-white">${calculation?.breakdown.transport_cost} ({calculation?.percentages.Transport}%)</span>
              </div>

              <div className="flex justify-between items-center p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                <span className="flex items-center gap-2 font-semibold text-slate-200"><Hotel className="w-4 h-4 text-purple-400" /> Hotel</span>
                <span className="font-bold text-white">${calculation?.breakdown.hotel_cost} ({calculation?.percentages.Hotel}%)</span>
              </div>

              <div className="flex justify-between items-center p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                <span className="flex items-center gap-2 font-semibold text-slate-200"><Utensils className="w-4 h-4 text-emerald-400" /> Food</span>
                <span className="font-bold text-white">${calculation?.breakdown.food_cost} ({calculation?.percentages.Food}%)</span>
              </div>

              <div className="flex justify-between items-center p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                <span className="flex items-center gap-2 font-semibold text-slate-200"><Compass className="w-4 h-4 text-amber-400" /> Activities</span>
                <span className="font-bold text-white">${calculation?.breakdown.activity_cost} ({calculation?.percentages.Activities}%)</span>
              </div>

              <div className="flex justify-between items-center p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                <span className="flex items-center gap-2 font-semibold text-slate-200"><ShoppingBag className="w-4 h-4 text-pink-400" /> Shopping & Misc</span>
                <span className="font-bold text-white">${calculation?.breakdown.shopping_cost} ({calculation?.percentages.Shopping}%)</span>
              </div>
            </div>

            {/* Pie Chart */}
            <div className="w-56 h-56 mx-auto">
              <Doughnut data={pieData} options={{ plugins: { legend: { display: false } } }} />
            </div>

          </div>

        </div>

      </div>

    </div>
  );
};

export default BudgetPlannerPage;
