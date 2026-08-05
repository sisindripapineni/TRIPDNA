import React, { useState } from 'react';
import { CheckSquare, Plus, Trash2, ShieldCheck, Sparkles } from 'lucide-react';
import { useNotification } from '../context/NotificationContext';

const ChecklistPage = () => {
  const { addToast } = useNotification();

  const [items, setItems] = useState([
    { id: 1, name: 'Passport & Visa Copies', category: 'Documents', completed: true },
    { id: 2, name: 'Travel Insurance Documents', category: 'Documents', completed: true },
    { id: 3, name: 'Universal Power Adapter', category: 'Electronics', completed: false },
    { id: 4, name: 'Portable Power Bank (10,000mAh)', category: 'Electronics', completed: true },
    { id: 5, name: 'Prescription Medicines & First Aid', category: 'Health', completed: false },
    { id: 6, name: 'UV Sunscreen & Sunglasses', category: 'Essentials', completed: false },
    { id: 7, name: 'Comfortable Trekking Shoes', category: 'Clothes', completed: false },
    { id: 8, name: 'Camera & Extra Memory Cards', category: 'Electronics', completed: false }
  ]);

  const [newItemName, setNewItemName] = useState('');
  const [newItemCategory, setNewItemCategory] = useState('Essentials');

  const categories = ['Documents', 'Electronics', 'Essentials', 'Clothes', 'Health'];

  const toggleItem = (id) => {
    setItems(items.map(item => item.id === id ? { ...item, completed: !item.completed } : item));
  };

  const addItem = (e) => {
    e.preventDefault();
    if (!newItemName.trim()) return;
    const newItem = {
      id: Date.now(),
      name: newItemName.trim(),
      category: newItemCategory,
      completed: false
    };
    setItems([...items, newItem]);
    setNewItemName('');
    addToast('Item added to packing checklist!', 'success');
  };

  const deleteItem = (id) => {
    setItems(items.filter(item => item.id !== id));
    addToast('Item removed.', 'info');
  };

  const completedCount = items.filter(i => i.completed).length;
  const progressPercent = items.length > 0 ? Math.round((completedCount / items.length) * 100) : 0;

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">
      
      <div>
        <h1 className="text-3xl font-extrabold text-white flex items-center gap-2">
          <CheckSquare className="w-7 h-7 text-indigo-400" /> Travel Packing Checklist
        </h1>
        <p className="text-xs text-slate-400 mt-1">Never forget essential documents, tech, or health items for your journey.</p>
      </div>

      {/* Progress Bar */}
      <div className="glass-panel p-6 rounded-3xl border border-slate-700/80 space-y-3">
        <div className="flex justify-between items-center text-xs font-bold text-slate-200">
          <span>Packing Readiness</span>
          <span className="text-emerald-400 font-extrabold text-sm">{progressPercent}% Ready ({completedCount}/{items.length} Packed)</span>
        </div>
        <div className="w-full h-3 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
          <div
            className="h-full bg-gradient-to-r from-blue-600 via-indigo-600 to-emerald-500 transition-all duration-500"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Add New Item Form */}
      <form onSubmit={addItem} className="glass-panel p-4 rounded-2xl border border-slate-800 flex flex-col sm:flex-row gap-3">
        <input
          type="text"
          value={newItemName}
          onChange={(e) => setNewItemName(e.target.value)}
          placeholder="Add custom packing item (e.g. Scuba Goggles)..."
          className="flex-1 px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:border-indigo-500"
        />
        <select
          value={newItemCategory}
          onChange={(e) => setNewItemCategory(e.target.value)}
          className="px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 text-xs font-semibold focus:outline-none"
        >
          {categories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
        </select>
        <button
          type="submit"
          className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shrink-0"
        >
          <Plus className="w-4 h-4" /> Add Item
        </button>
      </form>

      {/* Grouped Checklist */}
      <div className="space-y-6">
        {categories.map(cat => {
          const catItems = items.filter(i => i.category === cat);
          if (catItems.length === 0) return null;

          return (
            <div key={cat} className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-3">
              <h3 className="text-sm font-bold text-indigo-300 uppercase tracking-wider">{cat}</h3>
              <div className="space-y-2">
                {catItems.map(item => (
                  <div
                    key={item.id}
                    className={`flex justify-between items-center p-3 rounded-xl border transition-all ${
                      item.completed
                        ? 'bg-emerald-950/20 border-emerald-800/40 text-slate-400 line-through'
                        : 'bg-slate-900/80 border-slate-800 text-slate-200'
                    }`}
                  >
                    <label className="flex items-center gap-3 cursor-pointer flex-1">
                      <input
                        type="checkbox"
                        checked={item.completed}
                        onChange={() => toggleItem(item.id)}
                        className="w-4 h-4 rounded bg-slate-900 border-slate-700 text-indigo-600 focus:ring-0"
                      />
                      <span className="text-sm font-medium">{item.name}</span>
                    </label>
                    <button
                      onClick={() => deleteItem(item.id)}
                      className="p-1 text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

    </div>
  );
};

export default ChecklistPage;
