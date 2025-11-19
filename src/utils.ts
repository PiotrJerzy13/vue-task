import { onMounted, shallowRef, type ShallowRef } from "vue";

// export function useExampleData<T extends Record<string, any>>() {
//   const data: ShallowRef<T[] | null> = shallowRef(null);

//   onMounted(() => {
//     fetch("/large_data.csv")
//       .then((r) => {
//         if (!r.ok) throw new Error(`HTTP ${r.status}`);
//         return r.text();
//       })
//       .then((r) => (data.value = csvToArray<T>(r)))
//       .catch((err) => {
//         console.error("CSV load failed:", err);
//         data.value = [];
//       });
//   });

//   return data;
// }

export function useExampleData<T extends Record<string, any>>() {
  const data: ShallowRef<T[] | null> = shallowRef(null);

  onMounted(() => {
    console.log('🔄 Fetching from: /large_data.csv'); // ✅ Add this
    
    fetch("/large_data.csv")
      .then((r) => {
        console.log('📡 Response status:', r.status);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.text();
      })
      .then((r) => {
        console.log('✅ Data loaded, first 200 chars:', r.substring(0, 200));
        data.value = csvToArray<T>(r);
      })
      .catch((err) => {
        console.error("CSV load failed:", err);
        data.value = [];
      });
  });

  return data;
}


function csvToArray<T extends Record<string, any>>(input: string) {
  const lines = input.trim().split("\n").filter(line => line.trim().length > 0);
  
  if (lines.length === 0) return [] as T[];
  
  const headerLine = lines.shift()!;
  const headers = headerLine.split(",").map(h => h.trim());

  // Validate required headers
  const required = ['account', 'amount', 'currency', 'category'];
  const missing = required.filter(h => !headers.includes(h));
  if (missing.length > 0) {
    console.error(`CSV missing required columns: ${missing.join(', ')}`);
    return [] as T[];
  }

  const result: T[] = [];
  
  for (let lineNum = 0; lineNum < lines.length; lineNum++) {
    const line = lines[lineNum].trim();
    
    if (line.length === 0) continue;
    
    const values = line.split(",").map(v => v.trim());

    if (values.length !== headers.length) {
      console.warn(
        `Line ${lineNum + 2}: expected ${headers.length} columns, got ${values.length}`
      );
      
      while (values.length < headers.length) {
        values.push('');
      }
      
      if (values.length > headers.length) {
        values.length = headers.length;
      }
    }

    const row: Record<string, string> = {};
    
    for (let i = 0; i < headers.length; i++) {
      row[headers[i]] = values[i] ?? '';
    }

    if (row.amount) {
      const amount = Number(row.amount);
      if (isNaN(amount)) {
        console.warn(`Line ${lineNum + 2}: invalid amount "${row.amount}", using 0`);
        row.amount = '0';
      }
    }

    if (row.currency && !/^[A-Z]{3}$/i.test(row.currency)) {
      console.warn(`Line ${lineNum + 2}: invalid currency "${row.currency}", using PLN`);
      row.currency = 'PLN';
    }

    if (row.account && row.amount && row.currency && row.category) {
      result.push(row as T);
    }
  }
  
  return result;
}

// ✅ XML generation for large datasets
export function toXml(input: Record<string, any>[]): string {
  if (!input || input.length === 0) {
    return '<?xml version="1.0" encoding="UTF-8"?>\n<records></records>';
  }

  // For very large datasets, only generate preview
  const isLarge = input.length > 10000;
  const itemsToProcess = isLarge ? input.slice(0, 1000) : input;

  const parts: string[] = ['<?xml version="1.0" encoding="UTF-8"?>', '<records>'];
  
  for (const item of itemsToProcess) {
    parts.push('  <record>');
    
    for (const key in item) {
      if (!/^[a-zA-Z_][\w.-]*$/.test(key)) {
        console.warn(`Invalid XML tag name: ${key}, skipping`);
        continue;
      }
      
      const value = escapeXml(String(item[key]));
      parts.push(`    <${key}>${value}</${key}>`);
    }
    
    parts.push('  </record>');
  }
  
  // Add comment for truncated data
  if (isLarge) {
    parts.push(`  <!-- Showing first 1000 of ${input.length} records -->`);
  }
  
  parts.push('</records>');
  
  return parts.join('\n');
}

function escapeXml(str: string): string {
  const escapeMap: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&apos;'
  };
  
  return str.replace(/[&<>"']/g, (char) => escapeMap[char]);
}

// ✅ OPTIMIZED: Faster grouping for large datasets
export function dataGroup<T extends Record<string, any>, K extends keyof T>(
  input: T[],
  key: K,
) {
  const result: Record<string, T[]> = {};
  const keyStr = key as string;
  
  for (const item of input) {
    const groupKey = String(item[key]);
    
    if (!result[groupKey]) {
      result[groupKey] = [];
    }
    
    // Create copy without the grouping key
    const copy: any = {};
    for (const k in item) {
      if (k !== keyStr) {
        copy[k] = item[k];
      }
    }
    
    result[groupKey].push(copy);
  }
  
  return result;
}