type Source = { file:"left"|"right"; row:number; output:number|null };
type Field = { left:number; right:number };

export function stackCoverage<F extends Field>(fields:F[], records:Source[], value:(r:Source,f:F)=>string|null) {
  return fields.map((field,i) => {
    let absent = 0, blank = 0, left = 0, right = 0, omitted = 0;
    for (const r of records) {
      const cell = value(r,field);
      if (r.output === null) {
        if (cell?.trim()) omitted++;
      } else if (cell === null) absent++;
      else if (!cell.trim()) blank++;
      else if (r.file === "left") left++;
      else right++;
    }
    const filled = left+right;
    return { field:i+1, left_column:field.left+1 || null, right_column:field.right+1 || null,
      filled, absent, blank, from_left:left, from_right:right, filled_omitted:omitted,
      planned:filled+absent+blank };
  });
}
export function belowCoverage(rows:ReturnType<typeof stackCoverage>, threshold:number) {
  return rows.filter(r=>r.filled*100 < threshold*r.planned)
    .sort((a,b)=>a.filled-b.filled || a.field-b.field);
}
