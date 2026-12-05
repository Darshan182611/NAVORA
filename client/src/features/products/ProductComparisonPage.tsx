import { Award, CheckCircle2, ChevronDown, Smartphone, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Badge, statusToTone } from '../../components/ui/Badge';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/StatePanel';
import { normalizeApiError } from '../../services/apiClient';
import { getWorkflowById, listWorkflows } from '../../services/workflowService';
import { WorkflowRun } from '../../types/api';

interface ProductDto {
  id: string;
  sku: string;
  name: string;
  brand: string;
  category: string;
  price: number;
  currency: string;
  specifications: {
    batteryMah: number;
    cameraMp: number;
    display: string;
    storageGb: number;
    ramGb: number;
    processor: string;
  };
}

interface CompareProductsOutput {
  category: string;
  maxPriceInr: number | null;
  criteria: string[];
  products: ProductDto[];
  highlights: Record<string, string>;
}

export function ProductComparisonPage() {
  const [searchParams] = useSearchParams();
  const workflowIdParam = searchParams.get('workflowId');

  const [workflow, setWorkflow] = useState<WorkflowRun | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadComparison = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (workflowIdParam) {
        const wf = await getWorkflowById(workflowIdParam);
        setWorkflow(wf);
      } else {
        const all = await listWorkflows();
        const latest =
          all.find(
            (w) =>
              w.interpretedIntent.workflowType === 'PRODUCT_COMPARISON' &&
              w.status === 'COMPLETED',
          ) ??
          all.find((w) => w.interpretedIntent.workflowType === 'PRODUCT_COMPARISON') ??
          null;
        setWorkflow(latest);
      }
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [workflowIdParam]);

  useEffect(() => {
    void loadComparison();
  }, [loadComparison]);

  if (loading) {
    return (
      <Card>
        <LoadingState message="Loading product comparison workflow..." />
      </Card>
    );
  }

  if (error) {
    return <ErrorState message={error} onRetry={() => void loadComparison()} />;
  }

  if (!workflow) {
    return (
      <Card>
        <CardHeader
          title="Product Comparison"
          subtitle="Powered by completed PRODUCT_COMPARISON workflows"
        />
        <EmptyState
          title="No product comparison workflow run yet"
          description="Use the Command Center or Intent Processing screen to compare smartphones (for example: Compare three smartphones under ₹30,000 based on price, battery and camera)."
          action={
            <Link
              to="/intent"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-teal-500 text-slate-950 hover:bg-teal-400"
            >
              <Sparkles className="w-4 h-4" />
              Plan Product Comparison
            </Link>
          }
        />
      </Card>
    );
  }

  const compareStep = workflow.steps.find(
    (s) => s.action === 'compare_products' || s.action === 'search_products',
  );
  const output = (compareStep?.output as CompareProductsOutput | undefined) ?? null;
  const products = output?.products ?? [];
  const highlights = output?.highlights ?? {};
  const criteria = output?.criteria ?? [];

  return (
    <div className="space-y-6">
      {/* Active Intent Banner */}
      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-teal-400 font-medium">
              <Smartphone className="w-4 h-4" />
              <span>WORKFLOW PROVENANCE</span>
            </div>
            <p className="text-base font-semibold text-slate-100">“{workflow.rawPrompt}”</p>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span>
                Criteria:{' '}
                <strong className="text-slate-200">
                  {criteria.length > 0 ? criteria.join(', ') : 'standard specs'}
                </strong>
              </span>
              {output?.maxPriceInr && (
                <span>
                  · Max Budget:{' '}
                  <strong className="text-slate-200">
                    ₹{output.maxPriceInr.toLocaleString('en-IN')}
                  </strong>
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={statusToTone(workflow.status)}>{workflow.status}</Badge>
            <Badge tone={compareStep?.verified ? 'emerald' : 'slate'}>
              <CheckCircle2 className="w-3 h-3" />
              Verified: {compareStep?.verified ? 'True' : 'False'}
            </Badge>
          </div>
        </div>
      </Card>

      {workflow.status !== 'COMPLETED' ? (
        <ErrorState
          title={`Workflow is ${workflow.status}`}
          message={
            workflow.error ??
            'This comparison workflow has not completed yet. Inspect it in Intent Processing.'
          }
        />
      ) : products.length === 0 ? (
        <Card>
          <EmptyState
            title="Workflow completed with 0 matching products"
            description="No products in the catalog matched the requested budget and category filters."
          />
        </Card>
      ) : (
        <>
          {/* Side-by-Side Comparison Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {products.map((product) => {
              const isBestPrice = highlights.bestPrice?.startsWith(product.name);
              const isBestBattery = highlights.bestBattery?.startsWith(product.name);
              const isBestCamera = highlights.bestCamera?.startsWith(product.name);

              return (
                <Card key={product.id} className="p-5 flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-1.5 min-h-[24px]">
                      {isBestPrice && (
                        <Badge tone="emerald">
                          <Award className="w-3 h-3" />
                          Best Price
                        </Badge>
                      )}
                      {isBestBattery && (
                        <Badge tone="teal">
                          <Award className="w-3 h-3" />
                          Best Battery
                        </Badge>
                      )}
                      {isBestCamera && (
                        <Badge tone="cyan">
                          <Award className="w-3 h-3" />
                          Best Camera
                        </Badge>
                      )}
                    </div>

                    <div>
                      <p className="text-xs text-slate-400 uppercase tracking-wider">
                        {product.brand}
                      </p>
                      <h3 className="text-base font-semibold text-slate-100 mt-0.5">
                        {product.name}
                      </h3>
                      <p className="text-xl font-bold text-teal-400 mt-2">
                        ₹{product.price.toLocaleString('en-IN')}
                      </p>
                    </div>

                    <dl className="grid grid-cols-2 gap-2 pt-3 border-t border-[#1e293b] text-xs">
                      <div>
                        <dt className="text-slate-500">Battery</dt>
                        <dd className="text-slate-200 font-medium">
                          {product.specifications.batteryMah} mAh
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Camera</dt>
                        <dd className="text-slate-200 font-medium">
                          {product.specifications.cameraMp} MP
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Storage / RAM</dt>
                        <dd className="text-slate-200 font-medium">
                          {product.specifications.storageGb}GB / {product.specifications.ramGb}GB
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Processor</dt>
                        <dd className="text-slate-200 font-medium truncate">
                          {product.specifications.processor}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Specification Matrix Table */}
          <Card>
            <CardHeader
              title="Specification Matrix"
              subtitle="Direct comparison of verified catalog records"
            />
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#1e293b] text-xs text-slate-400">
                    <th className="py-3 px-5 font-medium">Specification</th>
                    {products.map((p) => (
                      <th key={p.id} className="py-3 px-4 font-semibold text-slate-200">
                        {p.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e293b]">
                  <tr>
                    <td className="py-3 px-5 text-slate-400">Price (INR)</td>
                    {products.map((p) => (
                      <td key={p.id} className="py-3 px-4 font-medium text-teal-300">
                        ₹{p.price.toLocaleString('en-IN')}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 px-5 text-slate-400">Battery</td>
                    {products.map((p) => (
                      <td key={p.id} className="py-3 px-4 text-slate-200">
                        {p.specifications.batteryMah} mAh
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 px-5 text-slate-400">Camera</td>
                    {products.map((p) => (
                      <td key={p.id} className="py-3 px-4 text-slate-200">
                        {p.specifications.cameraMp} MP
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 px-5 text-slate-400">Display</td>
                    {products.map((p) => (
                      <td key={p.id} className="py-3 px-4 text-slate-200">
                        {p.specifications.display}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 px-5 text-slate-400">Storage / RAM</td>
                    {products.map((p) => (
                      <td key={p.id} className="py-3 px-4 text-slate-200">
                        {p.specifications.storageGb} GB / {p.specifications.ramGb} GB
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-3 px-5 text-slate-400">Processor</td>
                    {products.map((p) => (
                      <td key={p.id} className="py-3 px-4 text-slate-200">
                        {p.specifications.processor}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>

          {/* Intent Result Summary */}
          {Object.keys(highlights).length > 0 && (
            <Card className="p-5">
              <h3 className="text-sm font-semibold text-slate-100 mb-2">
                Intent Result Summary
              </h3>
              <ul className="space-y-1.5 text-sm text-slate-300">
                {highlights.bestPrice && (
                  <li>
                    <strong className="text-emerald-300">Lowest Price:</strong>{' '}
                    {highlights.bestPrice}
                  </li>
                )}
                {highlights.bestBattery && (
                  <li>
                    <strong className="text-teal-300">Largest Battery:</strong>{' '}
                    {highlights.bestBattery}
                  </li>
                )}
                {highlights.bestCamera && (
                  <li>
                    <strong className="text-cyan-300">Highest Camera Resolution:</strong>{' '}
                    {highlights.bestCamera}
                  </li>
                )}
              </ul>
            </Card>
          )}
        </>
      )}

      {/* Expandable Technical Diagnostics */}
      <details className="rounded-xl bg-[#0f172a] border border-[#1e293b] p-4 text-xs text-slate-400">
        <summary className="cursor-pointer font-medium text-slate-300 flex items-center gap-1.5 select-none">
          <ChevronDown className="w-3.5 h-3.5" />
          Technical Diagnostics
        </summary>
        <div className="mt-3 space-y-1 font-mono text-[11px]">
          <div>Workflow ID: {workflow._id}</div>
          <div>Action: {compareStep?.action ?? 'n/a'}</div>
          <div>Idempotency Key: {compareStep?.idempotencyKey ?? 'n/a'}</div>
        </div>
      </details>
    </div>
  );
}
