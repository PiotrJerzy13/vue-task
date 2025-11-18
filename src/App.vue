<template>
  <div>
    <label>xml<input type="radio" value="xml" v-model="view" /></label>
    <label>table<input type="radio" value="table" v-model="view" /></label>
    
    <label v-if="view === 'table'" style="margin-left: 20px;">
      Group by:
      <select v-model="groupBy">
        <option value="category">Category</option>
        <option value="currency">Currency</option>
        <option value="account">Account</option>
      </select>
    </label>
  </div>

  <template v-if="view === 'xml'">
    <h2>XML</h2>
    <pre v-if="data && data.length < 5000">{{ xml }}</pre>
    <div v-else-if="data" style="padding: 20px; color: #666;">
      <p>XML generated for {{ data.length.toLocaleString() }} rows</p>
      <p style="font-size: 0.9em;">(Too large to display in browser)</p>
    </div>
  </template>

  <template v-else>
    <h2>Grouped table</h2>
    
    <div v-if="!ratesLoaded" style="padding: 20px; color: #666;">
      Loading currency rates...
    </div>
    
    <table v-else>
      <thead>
        <tr class="header">
          <td v-for="header in headers" :key="header">
            {{ header }}
          </td>
        </tr>
      </thead>
      <tbody>
        <template
          v-for="([key, value], idx) in Object.entries(groupedData)"
          :key="idx"
        >
          <tr @click="groupToggle(key)" class="group" style="cursor: pointer; background: #f5f5f5;">
            <td :colspan="headers.length">
              <div style="display: flex; justify-content: space-between; font-weight: bold;">
                <span>{{ groupBy }}: {{ key }}</span>
                <span style="font-size: 0.9em; color: #666;">
                  ({{ value.length }} {{ value.length === 1 ? 'row' : 'rows' }})
                  {{ hidden.has(key) ? '▶' : '▼' }}
                </span>
              </div>
            </td>
          </tr>

          <template v-if="!hidden.has(key)">
            <tr v-for="(row, rowIdx) in visibleGroupData[key]" :key="`${key}-${rowIdx}`">
              <td v-for="(cellValue, cellKey) in row" :key="cellKey">
                {{ cellValue }}
              </td>
            </tr>
            
            <tr v-if="value.length > 100">
              <td :colspan="headers.length" style="text-align: center; padding: 10px; background: #f9f9f9; color: #666;">
                Showing first 100 of {{ value.length.toLocaleString() }} rows
              </td>
            </tr>

            <tr v-if="value.length > 1">
              <td :colspan="headers.length" style="text-align: right; font-weight: bold; background: #f0f0f0;">
                Total: {{ groupTotals[key]?.toFixed(2) ?? '0.00' }} PLN
              </td>
            </tr>
          </template>
        </template>
      </tbody>
    </table>
  </template>

  <template v-if="data && data.length > 0 && data.length < 100">
    <h2>Edit Data ({{ data.length }} rows)</h2>
    <table>
      <tr v-for="(item, idx) in data" :key="idx">
        <td v-for="(_, key) in item" :key="key">
          <input type="text" v-model="item[key]" />
        </td>
      </tr>
    </table>
  </template>
  
  <div v-else-if="data && data.length >= 100" style="padding: 20px; color: #666;">
    <p>Dataset too large to edit in browser ({{ data.length.toLocaleString() }} rows)</p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { dataGroup, toXml, useExampleData } from "./utils";

const view = ref<"xml" | "table">("table");
const groupBy = ref<"category" | "currency" | "account">("category");

type Data = {
  account: string;
  category: string;
  amount: string;
  currency: string;
  [key: string]: string;
};

const data = useExampleData<Data>();

// ✅ TASK 1: Only compute XML when viewing it (avoids recomputing while typing)
const xml = computed(() => {
  if (view.value !== 'xml' || !data.value) return '';
  return toXml(data.value);
});

// ✅ TASK 2: Dynamic grouping by category/currency/account
const groupedData = computed(() =>
  data.value ? dataGroup(data.value, groupBy.value) : {}
);

const headers = computed(() =>
  Object.keys(data.value?.[0] ?? {}).filter((i) => i !== groupBy.value)
);

const hidden = ref(new Set<string>());

// Auto-collapse all groups for large datasets
watch(() => data.value?.length, (newLength, oldLength) => {
  if (newLength && newLength > 10000 && (!oldLength || oldLength <= 10000)) {
    const groups = groupedData.value;
    hidden.value = new Set(Object.keys(groups));
  } else if (newLength && newLength <= 10000 && oldLength && oldLength > 10000) {
    // Clear hidden when dataset becomes small again
    hidden.value = new Set();
  }
}, { immediate: true });

// Reset hidden groups when groupBy changes
watch(groupBy, () => {
  if (data.value && data.value.length > 10000) {
    const groups = groupedData.value;
    hidden.value = new Set(Object.keys(groups));
  } else {
    hidden.value = new Set();
  }
});

// ✅ OPTIMIZED: Pre-slice visible data for rendering (MOVED TO CORRECT LOCATION)
const visibleGroupData = computed(() => {
  const groups = groupedData.value;
  const result: Record<string, any[]> = {};
  
  for (const [key, items] of Object.entries(groups)) {
    if (!hidden.value.has(key)) {
      result[key] = (items as any[]).slice(0, 100);
    } else {
      result[key] = [];
    }
  }
  
  return result;
});

// ✅ FIXED: Ensure Vue reactivity with Set
function groupToggle(groupKey: string) {
  const newHidden = new Set(hidden.value);
  if (newHidden.has(groupKey)) {
    newHidden.delete(groupKey);
  } else {
    newHidden.add(groupKey);
  }
  hidden.value = newHidden;
}

// ✅ TASK 3: Currency conversion with batching
const currencyRates = ref<Record<string, number>>({ PLN: 1 });
const ratesLoaded = ref(false);

async function loadAllCurrencyRates() {
  if (!data.value || ratesLoaded.value) return;
  
  // Step 1: Gather all unique currencies with validation
  const currencies = [...new Set(
    data.value
      .map(d => d.currency?.toUpperCase())
      .filter((c): c is string => 
        c !== undefined && 
        c !== 'PLN' && 
        /^[A-Z]{3}$/.test(c)
      )
  )];
  
  if (currencies.length === 0) {
    ratesLoaded.value = true;
    return;
  }
  
  console.log(`Batch loading rates for ${currencies.length} currencies:`, currencies);
  
  // Step 2: Fetch all currencies in parallel
  const results = await Promise.allSettled(
    currencies.map(async (curr: string) => {
      try {
        const res = await fetch(`/currency/pln-to-${curr.toLowerCase()}`);
        
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        
        const text = await res.text();
        const rate = Number(text.trim());
        
        if (isNaN(rate) || rate <= 0) {
          throw new Error('Invalid rate returned');
        }
        
        return { currency: curr, rate };
      } catch (err) {
        console.warn(`Failed to fetch rate for ${curr}, using 1:1 fallback:`, err);
        return { currency: curr, rate: 1 };
      }
    })
  );
  
  // Step 3: Store all rates in cache
  const rates: Record<string, number> = { PLN: 1 };
  
  results.forEach((result) => {
    if (result.status === 'fulfilled') {
      rates[result.value.currency] = result.value.rate;
    }
  });
  
  currencyRates.value = rates;
  ratesLoaded.value = true;
  
  console.log(`Loaded ${Object.keys(rates).length} currency rates:`, rates);
}

// Load rates when data is available
watch(() => data.value, () => {
  if (data.value && !ratesLoaded.value) {
    loadAllCurrencyRates();
  }
}, { immediate: true });

// Calculate totals using cached rates (synchronous, fast)
const groupTotals = computed(() => {
  if (!ratesLoaded.value) return {};
  
  const groups = groupedData.value;
  const totals: Record<string, number> = {};
  
  for (const [key, items] of Object.entries(groups)) {
    let total = 0;
    
    for (const item of items as Data[]) {
      const amount = Number(item.amount);
      
      // Validate amount
      if (isNaN(amount) || amount < 0) {
        console.warn(`Invalid amount in ${key}:`, item.amount);
        continue;
      }
      
      // Validate currency exists
      const currency = item.currency?.toUpperCase();
      if (!currency) {
        console.warn(`Missing currency in ${key}`);
        continue;
      }
      
      const rate = currencyRates.value[currency] ?? 1;
      
      // Convert to PLN: amount / rate
      // Example: 100 EUR / 0.23 (1 PLN = 0.23 EUR) = 434.78 PLN
      total += amount / rate;
    }
    
    totals[key] = total;
  }
  
  return totals;
});
</script>

<style scoped>
pre {
  text-align: left;
  max-height: 500px;
  overflow: auto;
}

table {
  border-collapse: collapse;
  width: 100%;
  margin-top: 20px;
}

td {
  border: 1px solid #ddd;
  padding: 8px;
}

.header td {
  background-color: #f2f2f2;
  font-weight: bold;
}

.group {
  background-color: #f5f5f5;
}

.group:hover {
  background-color: #e8e8e8;
}
</style>