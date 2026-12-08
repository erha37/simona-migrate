import { useState, useEffect, useCallback } from "react";
import {
  Card,
  Col,
  Row,
  Typography,
  Statistic,
  Select,
  Button,
  Table,
  Spin,
  Alert,
  Tooltip,
} from "antd";
import {
  ReloadOutlined,
  BankOutlined,
  WalletOutlined,
} from "@ant-design/icons";
import ApexChart from "react-apexcharts";
import { spmUploadAPI } from "../services/api";
import styled from "styled-components";
import simonaTheme from "../theme/simonaTheme";

const Container = styled.div`
  padding: ${simonaTheme.spacing.xl};
  background-color: ${simonaTheme.background.primary};
  min-height: 100vh;
`;

const StyledCard = styled(Card)`
  border-radius: ${simonaTheme.borderRadius.lg};
  border: none;
  box-shadow: ${simonaTheme.shadows.md};
  transition: box-shadow ${simonaTheme.transition.normal}, transform ${simonaTheme.transition.fast};

  &:hover {
    box-shadow: ${simonaTheme.shadows.lg};
    transform: translateY(-2px);
  }
`;

const StatisticCard = styled(StyledCard)`
  background: ${(props) =>
    props.gradient ||
    `linear-gradient(135deg, ${simonaTheme.primary[500]} 0%, ${simonaTheme.primary[600]} 100%)`};
  color: white;

  .ant-statistic-title {
    color: rgba(255, 255, 255, 0.8);
    font-size: ${simonaTheme.typography.body2.fontSize};
    font-weight: 500;
  }

  .ant-statistic-content {
    color: white;
    font-size: ${simonaTheme.typography.h3.fontSize};
    font-weight: 700;
  }

  .ant-statistic-content-value {
    color: white;
  }
`;

const Header = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: ${simonaTheme.spacing.xl};
  padding-bottom: ${simonaTheme.spacing.md};
  border-bottom: 1px solid ${simonaTheme.border.light};

  h1 {
    margin: 0;
    color: ${simonaTheme.neutral[900]};
    font-size: ${simonaTheme.typography.h2.fontSize};
    font-weight: ${simonaTheme.typography.h2.fontWeight};
  }
`;

const StatsRow = styled(Row)`
  margin-bottom: ${simonaTheme.spacing.xl};
`;

const ChartRow = styled(Row)`
  margin-bottom: ${simonaTheme.spacing.xl};
`;

const ActionButtons = styled.div`
  display: flex;
  gap: ${simonaTheme.spacing.sm};
  align-items: center;
`;

const BULAN_LABEL = {
  "1": "Jan", "2": "Feb", "3": "Mar", "4": "Apr", "5": "Mei", "6": "Jun",
  "7": "Jul", "8": "Agu", "9": "Sep", "10": "Okt", "11": "Nov", "12": "Des",
};

function toMiliar(rupiah) {
  return Math.round((Number(rupiah) || 0) / 1_000_000_000 * 100) / 100;
}

function formatRupiah(value) {
  const n = Number(value) || 0;
  return "Rp " + n.toLocaleString("id-ID");
}

function Dashboard() {
  const { Title, Text } = Typography;

  const [periods, setPeriods] = useState([]); // [{bulan, tahun_anggaran}], terbaru dulu
  const [selectedPeriod, setSelectedPeriod] = useState(null); // "bulan-tahun"

  const [summary, setSummary] = useState({
    total_pagu: 0, total_realisasi: 0, total_sisa: 0,
    persen_realisasi: 0, jumlah_satker: 0,
  });
  const [trend, setTrend] = useState([]);
  const [jenisKegiatan, setJenisKegiatan] = useState([]);
  const [topSatker, setTopSatker] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const periodParams = () => {
    if (!selectedPeriod) return {};
    const [bulan, tahun_anggaran] = selectedPeriod.split("-");
    return { bulan, tahun_anggaran };
  };

  const fetchDashboardData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = periodParams();

      const summaryRes = await spmUploadAPI.getDashboardSummary(params);
      if (summaryRes.data.status !== "success") {
        throw new Error(summaryRes.data.msg || "Gagal memuat ringkasan dashboard");
      }
      setSummary(summaryRes.data.data);

      // periode tersedia dikirim bareng summary; isi pilihan filter kalau belum ada
      const avail = summaryRes.data.periode_tersedia || [];
      setPeriods(avail);
      if (!selectedPeriod && summaryRes.data.data.bulan) {
        setSelectedPeriod(`${summaryRes.data.data.bulan}-${summaryRes.data.data.tahun_anggaran}`);
      }

      const tahunAktif = summaryRes.data.data.tahun_anggaran;
      const [trendRes, jenisRes, topRes] = await Promise.all([
        spmUploadAPI.getDashboardTrend({ tahun_anggaran: tahunAktif }),
        spmUploadAPI.getDashboardJenisKegiatan(params),
        spmUploadAPI.getPerSatker({ ...params, sort_by: "realisasi", limit: 10 }),
      ]);

      if (trendRes.data.status === "success") setTrend(trendRes.data.data);
      if (jenisRes.data.status === "success") setJenisKegiatan(jenisRes.data.data);
      if (topRes.data.status === "success") setTopSatker(topRes.data.data);
    } catch (err) {
      setError(err.response?.data?.msg || err.message || "Gagal memuat dashboard");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPeriod]);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  // ===== Chart: tren Pagu vs Realisasi per bulan (tahun berjalan) =====
  const trendLineOptions = {
    chart: { type: "line", toolbar: { show: true }, zoom: { enabled: true }, fontFamily: simonaTheme.typography.fontFamily },
    stroke: { curve: "smooth", width: 3 },
    colors: [simonaTheme.chart.primary, simonaTheme.chart.success],
    xaxis: {
      categories: trend.map((t) => BULAN_LABEL[t.bulan] || t.bulan),
      labels: { style: { colors: simonaTheme.neutral[500], fontSize: "12px" } },
      axisBorder: { show: false },
      axisTicks: { show: false },
    },
    yaxis: {
      title: { text: "Miliar (Rp)", style: { color: simonaTheme.neutral[600] } },
      labels: { style: { colors: simonaTheme.neutral[500], fontSize: "12px" } },
    },
    tooltip: {
      theme: "light",
      style: { fontFamily: simonaTheme.typography.fontFamily },
      y: { formatter: (val) => `Rp ${val.toLocaleString("id-ID")} Miliar` },
    },
    legend: { position: "top", fontSize: "13px", labels: { colors: simonaTheme.neutral[600] } },
    grid: { borderColor: simonaTheme.border.light, strokeDashArray: 4 },
  };
  const trendLineSeries = [
    { name: "Pagu", data: trend.map((t) => toMiliar(t.total_pagu)) },
    { name: "Realisasi", data: trend.map((t) => toMiliar(t.total_realisasi)) },
  ];

  // ===== Chart: % realisasi per bulan =====
  const persenBarOptions = {
    chart: { type: "bar", toolbar: { show: false }, fontFamily: simonaTheme.typography.fontFamily },
    colors: [simonaTheme.chart.primary],
    xaxis: {
      categories: trend.map((t) => BULAN_LABEL[t.bulan] || t.bulan),
      labels: { style: { colors: simonaTheme.neutral[500], fontSize: "12px" } },
      axisBorder: { show: false },
      axisTicks: { show: false },
    },
    yaxis: {
      title: { text: "Persentase (%)", style: { color: simonaTheme.neutral[600] } },
      max: 100,
      labels: { style: { colors: simonaTheme.neutral[500], fontSize: "12px" }, formatter: (val) => `${val}%` },
    },
    tooltip: { theme: "light", y: { formatter: (val) => `${val.toFixed(1)}%` } },
    dataLabels: { enabled: false },
    grid: { borderColor: simonaTheme.border.light, strokeDashArray: 4 },
    plotOptions: { bar: { borderRadius: 4, columnWidth: "60%" } },
  };
  const persenBarSeries = [{ name: "Realisasi %", data: trend.map((t) => t.persen_realisasi) }];

  // ===== Chart: Jenis Kegiatan Anggaran (per Program) =====
  const jenisBarOptions = {
    chart: { type: "bar", toolbar: { show: false }, fontFamily: simonaTheme.typography.fontFamily },
    colors: [simonaTheme.chart.primary, simonaTheme.chart.success],
    plotOptions: { bar: { horizontal: true, borderRadius: 4, barHeight: "55%" } },
    xaxis: {
      categories: jenisKegiatan.map((j) => j.nama),
      labels: {
        style: { colors: simonaTheme.neutral[500], fontSize: "12px" },
        formatter: (val) => `${val}`,
      },
      title: { text: "Miliar (Rp)", style: { color: simonaTheme.neutral[600] } },
    },
    tooltip: {
      theme: "light",
      y: { formatter: (val) => `Rp ${val.toLocaleString("id-ID")} Miliar` },
    },
    dataLabels: { enabled: false },
    legend: { position: "top", fontSize: "13px", labels: { colors: simonaTheme.neutral[600] } },
    grid: { borderColor: simonaTheme.border.light, strokeDashArray: 4 },
  };
  const jenisBarSeries = [
    { name: "Pagu", data: jenisKegiatan.map((j) => toMiliar(j.pagu)) },
    { name: "Realisasi", data: jenisKegiatan.map((j) => toMiliar(j.realisasi)) },
  ];

  // ===== Table: Top Satker realisasi terbesar =====
  const topSatkerColumns = [
    {
      title: "Satker / UPT",
      dataIndex: "deskripsi_satker",
      key: "deskripsi_satker",
      render: (text) => <Text strong>{text}</Text>,
    },
    {
      title: "Pagu",
      dataIndex: "total_pagu",
      key: "total_pagu",
      align: "right",
      render: (v) => formatRupiah(v),
    },
    {
      title: "Realisasi",
      dataIndex: "total_realisasi",
      key: "total_realisasi",
      align: "right",
      render: (v) => formatRupiah(v),
    },
    {
      title: "% Realisasi",
      dataIndex: "persen_realisasi",
      key: "persen_realisasi",
      align: "center",
      render: (percent) => {
        let color = "green";
        if (percent < 50) color = "red";
        else if (percent < 75) color = "orange";
        return <Text style={{ color, fontWeight: "bold" }}>{percent}%</Text>;
      },
    },
  ];

  const periodOptions = periods.map((p) => ({
    value: `${p.bulan}-${p.tahun_anggaran}`,
    label: `${BULAN_LABEL[p.bulan] || p.bulan} ${p.tahun_anggaran}`,
  }));

  return (
    <Container>
      <Header>
        <Title level={2} style={{ margin: 0 }}>
          Dashboard Eksekutif — Realisasi Anggaran
        </Title>
        <ActionButtons>
          <Select
            value={selectedPeriod}
            onChange={setSelectedPeriod}
            style={{ width: 160 }}
            placeholder="Pilih periode"
            options={periodOptions}
          />
          <Tooltip title="Refresh">
            <Button icon={<ReloadOutlined />} onClick={fetchDashboardData} loading={loading} />
          </Tooltip>
        </ActionButtons>
      </Header>

      {error && (
        <Alert
          message="Error"
          description={error}
          type="error"
          closable
          style={{ marginBottom: simonaTheme.spacing.lg }}
          onClose={() => setError("")}
        />
      )}

      <Spin spinning={loading} tip="Memuat dashboard...">
        {/* KPI Cards */}
        <StatsRow gutter={[24, 24]}>
          <Col xs={24} sm={12} lg={6}>
            <StatisticCard gradient={`linear-gradient(135deg, ${simonaTheme.primary[500]} 0%, ${simonaTheme.primary[600]} 100%)`}>
              <Statistic title="Total Pagu" value={formatRupiah(summary.total_pagu)} />
            </StatisticCard>
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <StatisticCard gradient={`linear-gradient(135deg, ${simonaTheme.success[400]} 0%, ${simonaTheme.success[500]} 100%)`}>
              <Statistic title="Total Realisasi" value={formatRupiah(summary.total_realisasi)} />
            </StatisticCard>
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <StatisticCard gradient={`linear-gradient(135deg, ${simonaTheme.warning[400]} 0%, ${simonaTheme.warning[500]} 100%)`}>
              <Statistic title="Sisa Anggaran" value={formatRupiah(summary.total_sisa)} />
            </StatisticCard>
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <StatisticCard gradient={`linear-gradient(135deg, ${simonaTheme.danger[400]} 0%, ${simonaTheme.danger[500]} 100%)`}>
              <Statistic
                title={`% Realisasi (${summary.jumlah_satker} Satker)`}
                value={summary.persen_realisasi}
                suffix="%"
                prefix={summary.persen_realisasi >= 75 ? <BankOutlined /> : <WalletOutlined />}
              />
            </StatisticCard>
          </Col>
        </StatsRow>

        {/* Charts Row: tren */}
        <ChartRow gutter={[24, 24]}>
          <Col xs={24} lg={12}>
            <StyledCard title="Tren Pagu vs Realisasi per Bulan">
              <ApexChart options={trendLineOptions} series={trendLineSeries} type="line" height={300} />
            </StyledCard>
          </Col>
          <Col xs={24} lg={12}>
            <StyledCard title="% Realisasi per Bulan">
              <ApexChart options={persenBarOptions} series={persenBarSeries} type="bar" height={300} />
            </StyledCard>
          </Col>
        </ChartRow>

        {/* Jenis Kegiatan Anggaran */}
        <ChartRow gutter={[24, 24]}>
          <Col xs={24}>
            <StyledCard title="Jenis Kegiatan Anggaran (per Program)">
              <ApexChart
                options={jenisBarOptions}
                series={jenisBarSeries}
                type="bar"
                height={Math.max(200, jenisKegiatan.length * 80)}
              />
            </StyledCard>
          </Col>
        </ChartRow>

        {/* Top Satker */}
        <Row gutter={[24, 24]}>
          <Col xs={24}>
            <StyledCard title="UPT / Satker — Realisasi Terbesar">
              <Table
                columns={topSatkerColumns}
                dataSource={topSatker.map((item, idx) => ({ ...item, key: idx }))}
                pagination={false}
                loading={loading}
                rowKey="key"
              />
            </StyledCard>
          </Col>
        </Row>
      </Spin>
    </Container>
  );
}

export default Dashboard;