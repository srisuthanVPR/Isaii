import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Boxes,
  CheckCircle2,
  ClipboardCheck,
  Factory,
  HeartHandshake,
  Mic,
  Network,
  QrCode,
  Recycle,
  ShieldCheck,
} from 'lucide-react';
import { Card, Badge } from '../../components/ui/Primitives';

export default function LandingPage() {
  const workflowSteps = [
    'Customer Enquiry & BOM Feasibility',
    'Smart Quotation & Approval',
    'Material Reservation & Procurement',
    'Stage-Based Production & Collaboration',
    'Closed-Loop Quality & Rework',
    'QR Traceability & Artisan Wages',
  ];

  const capabilities = [
    {
      icon: ClipboardCheck,
      title: 'Order Feasibility & BOM Planning',
      desc: 'Calculates fabric, thread, trims, machine minutes, supplier lead times, and expected margins before accepting orders.',
    },
    {
      icon: Network,
      title: 'Disruption-Aware Cluster Collaboration',
      desc: 'Coordinates cutting, stitching, and finishing across regional village clusters when capacity or equipment constraints arise.',
    },
    {
      icon: HeartHandshake,
      title: 'Livelihood-Aware Fair Scheduling',
      desc: 'Balances delivery deadlines with equitable work distribution, transparent piece/daily/hourly wages, and income protection.',
    },
    {
      icon: ShieldCheck,
      title: 'Closed-Loop Quality & Rework',
      desc: 'Traces defects to material batches, stages, and machines with post-repair inspection and supervisor sign-off.',
    },
    {
      icon: Recycle,
      title: 'Circular Material Recovery',
      desc: 'Converts leftover offcuts into secondary products or transfers graded reusable materials between neighboring clusters.',
    },
    {
      icon: Mic,
      title: 'Voice-First Offline Artisan Portal',
      desc: 'Tamil and English voice commands with IndexedDB offline sync let rural artisans log work and check earnings reliably.',
    },
  ];

  return (
    <div>
      {/* Hero */}
      <section className="py-14 lg:py-20 px-4 sm:px-6 bg-[#123b2d] text-white border-b border-emerald-950">
        <div className="max-w-6xl mx-auto grid lg:grid-cols-2 gap-10 items-center">
          <div>
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-white leading-tight">
              Run your manufacturing cooperative
            </h1>
            <p className="mt-4 max-w-lg text-base text-emerald-50 leading-relaxed">
              Manage customer orders, track materials and production, resolve quality issues, and settle artisan wages in one workspace.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                to="/login"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#edcc89] hover:bg-amber-100 text-[#123b2d] font-semibold text-sm"
              >
                Sign In to ERP <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-emerald-200/60 text-white hover:bg-emerald-900 font-semibold text-sm"
              >
                Register Account
              </Link>
              <Link
                to="/verify"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-emerald-50 hover:underline"
              >
                <QrCode className="w-4 h-4" /> Verify Product Passport
              </Link>
            </div>
          </div>

          {/* Product Dashboard Preview */}
          <Card className="p-5 space-y-4 bg-[#faf8f4] text-slate-900 dark:bg-[#0c0f14] dark:text-zinc-100">
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <Factory className="w-4 h-4 text-[#14532d]" />
                <span className="font-bold text-sm">Connected Order-to-Delivery Lifecycle</span>
              </div>
              
            </div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {workflowSteps.map((step, idx) => (
                <div key={step} className="p-2.5 rounded-lg bg-white dark:bg-[#131820] border border-stone-200 dark:border-zinc-800 flex items-center gap-2 text-xs font-medium">
                  <span className="w-5 h-5 rounded-full bg-emerald-100 text-[#14532d] flex items-center justify-center font-bold text-[11px] shrink-0">
                    {idx + 1}
                  </span>
                  <span>{step}</span>
                </div>
              ))}
            </div>
            <div className="p-3 rounded-lg bg-white dark:bg-[#131820] border border-stone-200 dark:border-zinc-800 text-xs flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Boxes className="w-4 h-4 text-[#14532d]" />
                <span>BOM Reservation + Stage Dependencies + Deterministic Payroll</span>
              </div>
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            </div>
          </Card>
        </div>
      </section>

      {/* Capabilities */}
      <section className="py-14 px-4 sm:px-6 max-w-6xl mx-auto">
        <div className="max-w-2xl mb-8">
          <h2 className="text-2xl font-bold">Built for Real Rural Cooperative Operations</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
            Every module connects directly to live inventory, production tasks, quality records, and artisan payroll.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {capabilities.map((c) => {
            const Icon = c.icon;
            return (
              <Card key={c.title}>
                <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-[#14532d] dark:text-emerald-400 flex items-center justify-center mb-3">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-sm mb-1">{c.title}</h3>
                <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">{c.desc}</p>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Supported Role Workspaces */}
      <section className="py-12 px-4 sm:px-6 bg-white dark:bg-[#131820] border-t border-stone-200 dark:border-zinc-800">
        <div className="max-w-6xl mx-auto">
          <div className="max-w-2xl mb-6">
            <h2 className="text-xl font-bold">Role-Based Workspaces for Every Stakeholder</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
              Each participant signs in to a focused workspace tailored to their daily responsibilities.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4 text-xs">
            {[
              { role: 'Super Admin', desc: 'Cluster onboarding, regional network allocation, global reports, and audit logs.' },
              { role: 'Cluster Admin', desc: 'Orders, BOM planning, procurement, Kanban execution, quality rework, and payroll.' },
              { role: 'Artisan', desc: 'Daily stage tasks, attendance, quality photo uploads, transparent earnings, and voice commands.' },
              { role: 'Customer', desc: 'Product catalogue, custom bulk orders, quotation confirmation, live tracking, and QR verification.' },
              { role: 'Supplier', desc: 'Raw material catalogue, purchase request bids, delivery updates, and supply history.' },
            ].map((item) => (
              <Card key={item.role} className="space-y-1.5 bg-[#faf8f4] dark:bg-[#0c0f14]">
                <div className="font-bold text-sm text-[#14532d] dark:text-emerald-400">{item.role}</div>
                <p className="text-slate-600 dark:text-zinc-400 leading-relaxed">{item.desc}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
