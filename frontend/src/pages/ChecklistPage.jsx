import React, { useState, useEffect } from 'react';
import API from '../services/api';
import { CheckSquare, Plus, Trash2 } from 'lucide-react';
import { useNotification } from '../context/NotificationContext';
import { useAuth } from '../context/AuthContext';
import DataStateBadge from '../components/DataStateBadge';
import PageTransition from '../components/PageTransition';

const DEFAULT_ITEMS = [
  { id: 1, name: 'Passport & Visa Copies', category: 'Documents', completed: true },
  { id: 2, name: 'Travel Insurance Policy', category: 'Documents', completed: true },
  { id: 3, name: 'Universal Power Adapter', category: 'Electronics', completed: false },
  { id: 4, name: 'Portable Power Bank', category: 'Electronics', completed: true },
  { id: 5, name: 'Prescription Medicines & First Aid', category: 'Health', completed: false },
  { id: 6, name: 'UV Sunscreen & Polarized Sunglasses', category: 'Essentials', completed: false },
  { id: 7, name: 'Breathable Walking Footwear', category: 'Clothes', completed: false },
  { id: 8, name: 'Camera & Extra Memory Cards', category: 'Electronics', completed: false },
];

const ChecklistPage = () => {
  const { addToast } = useNotification();
  const { user } = useAuth();
  const [items,setItems]=useState([]);
  const [newItemName,setNewItemName]=useState('');
  const [newItemCategory,setNewItemCategory]=useState('Essentials');
  const [synced,setSynced]=useState(false);
  const categories=['Documents','Electronics','Essentials','Clothes','Health'];
  const refresh=async()=>{try{const r=await API.get('/checklist');setItems(r.data.items.map(i=>({...i,name:i.item_name})));setSynced(true)}catch{setSynced(false);addToast('Checklist sync failed.','error')}};
  useEffect(()=>{setItems([]);if(user)refresh()},[user?.id]);
  const toggleItem=async(id)=>{const item=items.find(i=>i.id===id);if(!item)return;try{await API.put(`/checklist/${id}`,{completed:!item.completed});await refresh()}catch{addToast('Update failed.','error')}};
  const addItem=async(e)=>{e.preventDefault();if(!newItemName.trim())return;try{await API.post('/checklist',{name:newItemName,category:newItemCategory});setNewItemName('');await refresh()}catch{addToast('Could not save item.','error')}};
  const deleteItem=async(id)=>{try{await API.delete(`/checklist/${id}`);await refresh()}catch{addToast('Could not remove item.','error')}};

  const completedCount = items.filter((i) => i.completed).length;
  const progressPercent = items.length > 0 ? Math.round((completedCount / items.length) * 100) : 0;

  return (
    <PageTransition className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#CBB89E]/45 dark:border-[#CBB89E]/15 pb-6">
        <div className="space-y-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C7754E]">
            Departure Preparation
          </span>
          <h1 className="font-editorial text-4xl sm:text-5xl font-semibold text-[#171A18] dark:text-[#F6F3EB] flex items-center gap-3">
            <CheckSquare className="w-7 h-7 text-[#C7754E]" /> Packing Checklist
          </h1>
          <p className="text-xs sm:text-sm text-[#48504B] dark:text-[#CBB89E]">
            Organize documents, electronics, attire, and health essentials before departure.
          </p>
        </div>
        <DataStateBadge state={synced?"live":"unavailable"} label={synced?"Saved to account":"Not synced"} />
      </div>

      {/* Readiness Progress */}
      <div className="editorial-panel p-6 rounded-3xl space-y-3">
        <div className="flex justify-between items-center text-xs font-semibold">
          <span className="uppercase tracking-wider text-[#6C746F] dark:text-[#CBB89E]">
            Packing Readiness
          </span>
          <span className="text-[#142D27] dark:text-[#F6F3EB] font-bold">
            {progressPercent}% Ready ({completedCount}/{items.length} Packed)
          </span>
        </div>
        <div className="w-full h-2.5 rounded-full bg-[#EFEAE0] dark:bg-[#171A18] overflow-hidden">
          <div
            className="h-full bg-[#C7754E] transition-all duration-500 rounded-full"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Add Item */}
      <form onSubmit={addItem} className="editorial-panel p-4 rounded-2xl flex flex-col sm:flex-row gap-3">
        <input
          type="text"
          value={newItemName}
          onChange={(e) => setNewItemName(e.target.value)}
          placeholder="Add packing item (e.g. Polarized Sunglasses)..."
          aria-label="New packing item"
          className="flex-1 px-4 py-2.5 rounded-xl editorial-input text-sm"
        />
        <select
          value={newItemCategory}
          onChange={(e) => setNewItemCategory(e.target.value)}
          aria-label="Packing item category"
          className="px-3.5 py-2.5 rounded-xl editorial-input text-xs font-semibold"
        >
          {categories.map((cat) => (
            <option key={cat} value={cat}>{cat}</option>
          ))}
        </select>
        <button
          type="submit"
          className="px-5 py-2.5 rounded-full bg-[#142D27] hover:bg-[#C7754E] text-[#F6F3EB] font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors shrink-0"
        >
          <Plus className="w-4 h-4" /> Add Item
        </button>
      </form>

      {/* Grouped Checklist */}
      <div className="space-y-5">
        {categories.map((cat) => {
          const catItems = items.filter((i) => i.category === cat);
          if (catItems.length === 0) return null;

          return (
            <div key={cat} className="editorial-panel p-6 rounded-3xl space-y-3">
              <h2 className="font-editorial text-2xl font-semibold text-[#142D27] dark:text-[#CBB89E]">
                {cat}
              </h2>
              <div className="space-y-2">
                {catItems.map((item) => (
                  <div
                    key={item.id}
                    className={`flex justify-between items-center p-3.5 rounded-2xl border transition-colors ${
                      item.completed
                        ? 'bg-[#EFEAE0]/60 dark:bg-[#142D27]/40 border-[#CBB89E]/40 text-[#6C746F] dark:text-[#9E998E] line-through'
                        : 'bg-[#FCFBF8] dark:bg-[#171A18] border-[#CBB89E]/50 dark:border-[#CBB89E]/15'
                    }`}
                  >
                    <label className="flex items-center gap-3 cursor-pointer flex-1">
                      <input
                        type="checkbox"
                        checked={item.completed}
                        onChange={() => toggleItem(item.id)}
                        className="w-4 h-4 accent-[#C7754E] rounded"
                      />
                      <span className="text-xs sm:text-sm font-medium">{item.name}</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => deleteItem(item.id)}
                      aria-label={`Remove ${item.name}`}
                      className="p-1.5 text-[#6C746F] hover:text-[#C7754E] transition-colors"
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
    </PageTransition>
  );
};

export default ChecklistPage;
