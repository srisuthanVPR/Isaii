/**
 * Deterministic financial & wage calculations.
 * Never delegates payroll or accounting arithmetic to an LLM.
 */

const calculateArtisanWage = ({
  wageType = 'piece_rate',
  approvedUnits = 0,
  pieceRatePerUnit = 150,
  daysWorked = 0,
  dailyWageRate = 550,
  hoursWorked = 0,
  hourlyWageRate = 85,
  overtimeHours = 0,
  overtimeHourlyRate = 100,
  deductions = 0,
}) => {
  const safeUnits = Math.max(0, Number(approvedUnits) || 0);
  const safePieceRate = Math.max(0, Number(pieceRatePerUnit) || 0);
  const safeDays = Math.max(0, Number(daysWorked) || 0);
  const safeDailyRate = Math.max(0, Number(dailyWageRate) || 0);
  const safeHours = Math.max(0, Number(hoursWorked) || 0);
  const safeHourlyRate = Math.max(0, Number(hourlyWageRate) || 0);
  const safeOtHours = Math.max(0, Number(overtimeHours) || 0);
  const safeOtRate = Math.max(0, Number(overtimeHourlyRate) || 0);
  const safeDeductions = Math.max(0, Number(deductions) || 0);

  let baseWageAmount = 0;
  let breakdown = '';

  if (wageType === 'daily') {
    baseWageAmount = safeDays * safeDailyRate;
    breakdown = `${safeDays} days × ₹${safeDailyRate}/day = ₹${baseWageAmount}`;
  } else if (wageType === 'hourly') {
    baseWageAmount = Math.round(safeHours * safeHourlyRate * 100) / 100;
    breakdown = `${safeHours} hours × ₹${safeHourlyRate}/hr = ₹${baseWageAmount}`;
  } else if (wageType === 'hybrid') {
    const dailyPart = safeDays * safeDailyRate;
    const piecePart = safeUnits * safePieceRate;
    baseWageAmount = dailyPart + piecePart;
    breakdown = `(${safeDays} days × ₹${safeDailyRate}) + (${safeUnits} units × ₹${safePieceRate}) = ₹${baseWageAmount}`;
  } else {
    baseWageAmount = safeUnits * safePieceRate;
    breakdown = `${safeUnits} approved units × ₹${safePieceRate}/unit = ₹${baseWageAmount}`;
  }

  const overtimeAmount = Math.round(safeOtHours * safeOtRate * 100) / 100;
  if (overtimeAmount > 0) {
    breakdown += ` + ${safeOtHours}h OT × ₹${safeOtRate}/h = ₹${overtimeAmount}`;
  }

  const totalAmount = Math.max(0, Math.round((baseWageAmount + overtimeAmount - safeDeductions) * 100) / 100);
  if (safeDeductions > 0) {
    breakdown += ` - ₹${safeDeductions} deductions = ₹${totalAmount}`;
  }

  return {
    wageType,
    hoursWorked: safeHours,
    hourlyRate: safeHourlyRate,
    approvedUnits: safeUnits,
    ratePerUnit: safePieceRate,
    baseWageAmount: Math.round(baseWageAmount * 100) / 100,
    overtimeHours: safeOtHours,
    overtimeAmount,
    deductions: safeDeductions,
    totalAmount,
    calculationBreakdown: breakdown,
  };
};

const calculateOrderProfitSimulation = ({
  quantity = 100,
  sellingPricePerUnit = 450,
  rawMaterialCostPerUnit = 160,
  laborCostPerUnit = 150,
  transportationTotal = 2500,
  electricityTotal = 1800,
  packagingPerUnit = 15,
  wastagePercent = 4,
  overheadPercent = 6,
}) => {
  const qty = Math.max(1, Number(quantity) || 1);
  const sp = Math.max(0, Number(sellingPricePerUnit) || 0);
  const rawPerUnit = Math.max(0, Number(rawMaterialCostPerUnit) || 0);
  const laborPerUnit = Math.max(0, Number(laborCostPerUnit) || 0);
  const transport = Math.max(0, Number(transportationTotal) || 0);
  const electricity = Math.max(0, Number(electricityTotal) || 0);
  const packPerUnit = Math.max(0, Number(packagingPerUnit) || 0);
  const wastePct = Math.max(0, Number(wastagePercent) || 0);
  const ovhPct = Math.max(0, Number(overheadPercent) || 0);

  const rawMaterialExpenses = qty * rawPerUnit;
  const labourCharges = qty * laborPerUnit;
  const packagingExpenses = qty * packPerUnit;
  const estimatedWastage = Math.round(rawMaterialExpenses * (wastePct / 100) * 100) / 100;
  const directSubtotal =
    rawMaterialExpenses + labourCharges + transport + electricity + packagingExpenses + estimatedWastage;
  const productionOverhead = Math.round(directSubtotal * (ovhPct / 100) * 100) / 100;
  const totalManufacturingCost = Math.round((directSubtotal + productionOverhead) * 100) / 100;
  const expectedRevenue = Math.round(qty * sp * 100) / 100;
  const estimatedProfit = Math.round((expectedRevenue - totalManufacturingCost) * 100) / 100;
  const profitMarginPercent = expectedRevenue > 0 ? Math.round((estimatedProfit / expectedRevenue) * 10000) / 100 : 0;

  const recommendations = [];
  if (profitMarginPercent >= 22) {
    recommendations.push('Accept order: Healthy margin above 22% threshold.');
  } else if (profitMarginPercent >= 10) {
    recommendations.push('Accept with optimization: Monitor wastage and overhead closely.');
  } else if (profitMarginPercent >= 0) {
    recommendations.push('Renegotiate selling price: Margin is below 10% safety buffer.');
  } else {
    recommendations.push('Do not accept at current price: Projected loss on order.');
  }

  if (wastePct > 5) {
    recommendations.push('Reduce material wastage: Convert fabric scraps via Waste-to-Wealth pipeline.');
  }
  if (qty >= 500) {
    recommendations.push('Evaluate cluster collaboration if deadline is tighter than single-cluster capacity.');
  }
  if (productionOverhead / Math.max(1, totalManufacturingCost) > 0.1) {
    recommendations.push('Review production expenses: Overhead exceeds 10% of total cost.');
  }

  return {
    quantity: qty,
    sellingPricePerUnit: sp,
    rawMaterialExpenses,
    labourCharges,
    transportationExpenses: transport,
    electricityExpenses: electricity,
    packagingExpenses,
    estimatedWastage,
    productionOverhead,
    totalManufacturingCost,
    costPerUnit: Math.round((totalManufacturingCost / qty) * 100) / 100,
    expectedRevenue,
    estimatedProfit,
    profitMarginPercent,
    recommendations,
  };
};

module.exports = { calculateArtisanWage, calculateOrderProfitSimulation };
