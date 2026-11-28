import PageHeader from '../../components/admin/PageHeader';
import CloudflareUsageSection from '../../components/admin/CloudflareUsageSection';
import SupabaseUsageSection from '../../components/admin/SupabaseUsageSection';

export default function Usage() {
  return (
    <div>
      <PageHeader
        title="الاستخدام"
        description="استهلاك العامل والتخزين في Cloudflare وSupabase خلال آخر 30 يوماً، مع تقديرات للتكلفة وتنبيهات الحدود المجانية."
      />
      <div className="space-y-8">
        <CloudflareUsageSection />
        <SupabaseUsageSection />
      </div>
    </div>
  );
}
