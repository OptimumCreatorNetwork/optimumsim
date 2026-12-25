/* micropolisJS. Adapted by Graeme McCutcheon from Micropolis.
 *
 * This code is released under the GNU GPL v3, with some additional terms.
 * Please see the files LICENSE and COPYING for details. Alternatively,
 * consult http://micropolisjs.graememcc.co.uk/LICENSE and
 * http://micropolisjs.graememcc.co.uk/COPYING
 *
 */

import { EventEmitter, Micro } from '../Micro.js';
import { Messages } from '../Messages.js';

export class Budget {

    constructor () {

        this.roadEffect = Micro.MAX_ROAD_EFFECT;
        this.policeEffect = Micro.MAX_POLICESTATION_EFFECT;
        this.fireEffect = Micro.MAX_FIRESTATION_EFFECT;
        this.totalFunds = 0;
        this.cityTax = 7;
        // Per-zone tax rates (default to cityTax)
        this.resTaxRate = 7;
        this.comTaxRate = 7;
        this.indTaxRate = 7;
        this.cashFlow = 0;
        this.taxFund = 0;

        // These values denote how much money is required to fully maintain the relevant services
        this.roadMaintenanceBudget = 0;
        this.fireMaintenanceBudget = 0;
        this.policeMaintenanceBudget = 0;

        // Percentage of budget used
        this.roadPercent = 1;
        this.firePercent = 1;
        this.policePercent = 1;

        // Cash value of spending. Should equal Math.round(_Fund * _Percent)
        this.roadSpend = 0;
        this.fireSpend = 0;
        this.policeSpend = 0;

        this.awaitingValues = false;
        this.autoBudget = true;

        // ── Municipal bonds ───────────────────────────────────────────
        // bondDebt: total outstanding principal across all issued bonds
        // bondInterestRate: annual interest rate applied each tax cycle
        // MAX_BOND_DEBT: cap on borrowing to prevent runaway debt
        this.bondDebt = 0;
        this.bondInterestRate = 0.07;
        this.MAX_BOND_DEBT = 50000;

        // ── Water supply & sewage ─────────────────────────────────────
        this.waterMaintenanceBudget = 0;
        this.waterPercent = 1;
        this.waterSpend = 0;
        this.waterEffect = Micro.MAX_WATER_EFFECT;

        // ── Education (hospitals & schools) ──────────────────────────
        this.educationMaintenanceBudget = 0;
        this.educationPercent = 1;
        this.educationSpend = 0;
        this.educationEffect = Micro.MAX_EDUCATION_EFFECT;

    }

    save (saveData) {
        for (var i = 0, l = Micro.BudgetProps.length; i < l; i++)
            saveData[Micro.BudgetProps[i]] = this[Micro.BudgetProps[i]];
    }

    load (saveData) {
        for (var i = 0, l = Micro.BudgetProps.length; i < l; i++)
            this[Micro.BudgetProps[i]] = saveData[Micro.BudgetProps[i]];

        EventEmitter.emitEvent(Messages.AUTOBUDGET_CHANGED, this.autoBudget);
        EventEmitter.emitEvent(Messages.FUNDS_CHANGED, this.totalFunds);
    } 

    // Convenience aliases used by the UI (budget panel)
    get roadFund () { return this.roadMaintenanceBudget; }
    get fireFund () { return this.fireMaintenanceBudget; }
    get policeFund () { return this.policeMaintenanceBudget; }
    get waterFund () { return this.waterMaintenanceBudget; }
    get educationFund () { return this.educationMaintenanceBudget; }

    // Returns the annual interest payment owed on outstanding bond debt.
    getBondAnnualPayment () {
        return Math.round(this.bondDebt * this.bondInterestRate);
    }

    // Issue a municipal bond: credit the city coffers immediately, add to debt.
    // Returns true if the bond was issued, false if the debt cap would be exceeded.
    issueBond ( amount ) {
        if (amount <= 0) return false;
        if (this.bondDebt + amount > this.MAX_BOND_DEBT) return false;
        this.bondDebt += amount;
        this.setFunds(this.totalFunds + amount);
        return true;
    }

    // Repay a portion (or all) of outstanding bond debt from city funds.
    // Returns the actual amount repaid (capped to available funds and outstanding debt).
    repayBond ( amount ) {
        if (amount <= 0) return 0;
        var actual = Math.min(amount, this.bondDebt, this.totalFunds);
        if (actual <= 0) return 0;
        this.bondDebt -= actual;
        this.setFunds(this.totalFunds - actual);
        return actual;
    }

    setAutoBudget (value) {
        this.autoBudget = value;
        EventEmitter.emitEvent(Messages.AUTOBUDGET_CHANGED, this.autoBudget);
    }

    // Set per-zone tax rates independently (0–20 each)
    setZoneTax (resTax, comTax, indTax) {
        this.resTaxRate = Math.max(0, Math.min(20, Math.round(resTax)));
        this.comTaxRate = Math.max(0, Math.min(20, Math.round(comTax)));
        this.indTaxRate = Math.max(0, Math.min(20, Math.round(indTax)));
        // cityTax is kept as the weighted average for backward-compat checks
        this.cityTax = Math.round((this.resTaxRate + this.comTaxRate + this.indTaxRate) / 3);
    }

    updateFundEffects () {
        // The caller is assumed to have correctly set the percentage spend
        this.roadSpend      = Math.round(this.roadMaintenanceBudget      * this.roadPercent);
        this.fireSpend      = Math.round(this.fireMaintenanceBudget      * this.firePercent);
        this.policeSpend    = Math.round(this.policeMaintenanceBudget    * this.policePercent);
        this.educationSpend = Math.round(this.educationMaintenanceBudget * this.educationPercent);

        // Update the effect this level of spending will have on infrastructure deterioration
        this.roadEffect      = Micro.MAX_ROAD_EFFECT;
        this.policeEffect    = Micro.MAX_POLICESTATION_EFFECT;
        this.fireEffect      = Micro.MAX_FIRESTATION_EFFECT;
        this.waterEffect     = Micro.MAX_WATER_EFFECT;
        this.educationEffect = Micro.MAX_EDUCATION_EFFECT;

        if (this.roadMaintenanceBudget > 0)      this.roadEffect      = Math.floor(this.roadEffect      * this.roadSpend      / this.roadMaintenanceBudget);
        if (this.fireMaintenanceBudget > 0)      this.fireEffect      = Math.floor(this.fireEffect      * this.fireSpend      / this.fireMaintenanceBudget);
        if (this.policeMaintenanceBudget > 0)    this.policeEffect    = Math.floor(this.policeEffect    * this.policeSpend    / this.policeMaintenanceBudget);
        if (this.waterMaintenanceBudget > 0)     this.waterEffect     = Math.floor(this.waterEffect     * this.waterSpend     / this.waterMaintenanceBudget);
        else this.waterEffect = Micro.MAX_WATER_EFFECT;
        if (this.educationMaintenanceBudget > 0) this.educationEffect = Math.floor(this.educationEffect * this.educationSpend / this.educationMaintenanceBudget);
        else this.educationEffect = Micro.MAX_EDUCATION_EFFECT;

    }

    collectTax ( gameLevel, census, comTaxMod, indFx ) {

        // How much would it cost to fully fund every service?
        this.policeMaintenanceBudget = census.policeStationPop * Micro.policeMaintenanceCost;
        this.fireMaintenanceBudget   = census.fireStationPop   * Micro.fireMaintenanceCost;
        // Water infrastructure: scales with total population (per 1000 residents)
        this.waterMaintenanceBudget = Math.floor(census.totalPop / 1000) * Micro.waterMaintenanceCost;
        // Education: cost per hospital and school (church) in the city
        this.educationMaintenanceBudget = (census.hospitalPop + census.churchPop) * Micro.educationMaintenanceCost;

        var roadCost = census.roadTotal * Micro.roadMaintenanceCost;
        var railCost = census.railTotal * Micro.railMaintenanceCost;
        this.roadMaintenanceBudget = Math.floor((roadCost + railCost) * Micro.RLevels[gameLevel])

        // Compute per-zone tax contributions using individual zone tax rates.
        // comTaxMod (e.g. -0.10 from small business incentive) reduces commercial yield.
        // indFx contains additive tax-rate modifiers from the industry specialization.
        // Residential population is normalised by 8 (one unit ≈ 8 residents) to match Valves.js.
        var comMod = (comTaxMod !== undefined) ? comTaxMod : 0;
        var specResMod = indFx ? (indFx.resTaxMod || 0) : 0;
        var specComMod = indFx ? (indFx.comTaxMod || 0) : 0;
        var specIndMod = indFx ? (indFx.indTaxMod || 0) : 0;

        var lva = census.landValueAverage;
        // Apply specialization modifiers as additive adjustments to effective tax rates (clamped to 0-20)
        var effectiveResTax = Math.max(0, Math.min(20, this.resTaxRate + specResMod));
        var effectiveComTax = Math.max(0, Math.min(20, Math.round(this.comTaxRate * (1 + comMod)) + specComMod));
        var effectiveIndTax = Math.max(0, Math.min(20, this.indTaxRate + specIndMod));

        // Optimum Sim: the original's sum left a city of 18,000 people losing money every year, and rounded small ones down
        // to nothing. Every home and job now pays something, more where the land is worth more, and nothing is rounded away.
        var worth = Micro.TAX_YIELD * (0.5 + lva / 120) * Micro.FLevels[gameLevel];
        this.taxFund = Math.round((census.resPop / 8 * effectiveResTax + census.comPop * effectiveComTax + census.indPop * effectiveIndTax) * worth);
    }

    /** Optimum Sim: once a month, a twelfth of the year's taxes comes in and a twelfth of its costs goes out.
        more: other costs a year, less anything they bring in */
    month ( gameLevel, census, comTaxMod, indFx, more ) {
        this.collectTax( gameLevel, census, comTaxMod, indFx );
        var on = census.totalPop > 0, spend = 0;
        this.updateFundEffects();
        this.waterSpend = Math.round(this.waterMaintenanceBudget * this.waterPercent);
        // nothing wears out, and nothing has to be paid for, until people have moved in
        if (on) spend = this.roadSpend + this.fireSpend + this.policeSpend + this.waterSpend + this.educationSpend + more;
        this.yearNet = this.cashFlow = this.taxFund - spend - this.getBondAnnualPayment();
        this.owed = (this.owed || 0) + this.yearNet / 12;
        var now = Math.trunc(this.owed); this.owed -= now;
        if (this.totalFunds + now >= 0) { this.setFunds(this.totalFunds + now); return; }
        // out of money: pay what there is, and services do that much less until things look up
        var due = -now, share = Math.max(0, Math.min(1, this.totalFunds / due));
        for (var k of ['road', 'fire', 'police', 'water', 'education']) this[k + 'Effect'] = Math.floor(this[k + 'Effect'] * share);
        this.setFunds(0); this.owed = 0;
        EventEmitter.emitEvent(Messages.NO_MONEY);
    }

    setTax ( amount ) {
        if (amount === this.cityTax) return;
        this.cityTax = amount;
        // Keep per-zone rates in sync when a global rate is set
        this.resTaxRate = amount;
        this.comTaxRate = amount;
        this.indTaxRate = amount;
    }

    setFunds ( amount ) {
        if (amount === this.totalFunds) return;
        this.totalFunds = Math.max(0, amount);
        EventEmitter.emitEvent(Messages.FUNDS_CHANGED, this.totalFunds);
        if (this.totalFunds === 0) EventEmitter.emitEvent(Messages.NO_MONEY);
    }

    spend ( amount ) {
        this.setFunds(this.totalFunds - amount);
    }

    shouldDegradeRoad () {
        return this.roadEffect < Math.floor(15 * Micro.MAX_ROAD_EFFECT / 16);
    }

}
