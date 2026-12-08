import { useState, useEffect, useCallback } from "react";
import {
  Row,
  Col,
  Card,
  Table,
  Upload,
  Button,
  message,
  Progress,
  Typography,
  Select,
  Space,
  Statistic,
  Alert,
  Empty,
  Spin,
} from "antd";
import { ToTopOutlined, ReloadOutlined } from "@ant-design/icons";
import { spmUploadAPI } from "../services/api";

const { Title, Text } = Typography;
const { Option } = Select;

const BULAN_OPTIONS = [
  { value: "1", label: "Januari" },
  { value: "2", label: "Februari" },
  { value: "3", label: "Maret" },
  { value: "4", label: "April" },
  { value: "5", label: "Mei" },
  { value: "6", label: "Juni" },
  { value: "7", label: "Juli" },
  { value: "8", label: "Agustus" },
  { value: "9", label: "September" },
  { value: "10", label: "Oktober" },
  { value: "11", label: "November" },
  { value: "12", label: "Desember" },
];

function formatRupiah(value) {
  const n = Number(value) || 0;
  return "Rp " + n.toLocaleString("id-ID");
}

function SpmUpload() {
  const [uploading, setUploading] = useState(false);
  const [loadingRekap, setLoadingRekap] = useState(true);
  const [rekap, setRekap] = useState([]);
  const [error, setError] = useState(null);
  const [filterBulan, setFilterBulan] = useState(undefined);
  const [filterTahun, setFilterTahun] = useState(undefined);
  const [lastUpload, setLastUpload] = useState(null);
  // cache rincian per kode_satker, supaya expand/collapse berulang tidak fetch ulang
  const [rincianCache, setRincianCache] = useState({});
  const [rincianLoadingKey, setRincianLoadingKey] = useState(null);
  const [expandedKeys, setExpandedKeys] = useState([]);

  const tahunOptions = Array.from({ length: 5 }, (_, i) => {
    const y = new Date().getFullYear() - i;
    return String(y);
  });

  const loadRekap = useCallback(async () => {
    setLoadingRekap(true);
    setError(null);
    try {
      const params = {};
      if (filterBulan) params.bulan = filterBulan;
      if (filterTahun) params.tahun_anggaran = filterTahun;

      const res = await spmUploadAPI.getPerSatker(params);
      if (res.data.status === "success") {
        setRekap(res.data.data || []);
      } else {
        setError(res.data.msg || "Gagal memuat rekap per satker");
      }
    } catch (err) {
      setError(
        err.response?.data?.msg ||
          "Gagal memuat rekap per satker. Pastikan server backend aktif."
      );
    } finally {
      setLoadingRekap(false);
    }
  }, [filterBulan, filterTahun]);

  useEffect(() => {
    loadRekap();
  }, [loadRekap]);

  // kasih key unik per baris (dibutuhkan antd Table utk nested/expandable rows)
  const addKeys = (nodes, prefix) =>
    (nodes || []).map((n, i) => {
      const key = `${prefix}-${n.kode}-${i}`;
      return {
        ...n,
        key,
        children: n.children ? addKeys(n.children, key) : undefined,
      };
    });

  // filter bulan/tahun berubah -> rincian yang sudah di-cache jadi basi, kosongkan
  useEffect(() => {
    setRincianCache({});
    setExpandedKeys([]);
  }, [filterBulan, filterTahun]);

  const handleExpandSatker = async (expanded, row) => {
    if (!expanded) {
      setExpandedKeys((keys) => keys.filter((k) => k !== row.kode_satker));
      return;
    }
    setExpandedKeys((keys) => [...keys, row.kode_satker]);

    if (rincianCache[row.kode_satker]) return; // sudah ada di cache

    setRincianLoadingKey(row.kode_satker);
    try {
      const params = { kode_satker: row.kode_satker };
      if (filterBulan) params.bulan = filterBulan;
      if (filterTahun) params.tahun_anggaran = filterTahun;

      const res = await spmUploadAPI.getRincianSatker(params);
      if (res.data.status === "success") {
        setRincianCache((prev) => ({
          ...prev,
          [row.kode_satker]: addKeys(res.data.data, row.kode_satker),
        }));
      } else {
        message.error(res.data.msg || "Gagal memuat rincian satker");
      }
    } catch (err) {
      message.error(err.response?.data?.msg || "Gagal memuat rincian satker");
    } finally {
      setRincianLoadingKey(null);
    }
  };

  const handleUpload = async ({ file, onSuccess, onError }) => {
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await spmUploadAPI.upload(formData);

      if (res.data.status === "success") {
        message.success(res.data.msg);
        setLastUpload(res.data.data);
        onSuccess(res.data);
        loadRekap();
      } else {
        message.error(res.data.msg || "Upload gagal");
        onError(new Error(res.data.msg));
      }
    } catch (err) {
      const msg =
        err.response?.data?.msg || "Upload gagal. Periksa format file.";
      message.error(msg);
      onError(err);
    } finally {
      setUploading(false);
    }
  };

  const totalPagu = rekap.reduce((a, r) => a + (Number(r.total_pagu) || 0), 0);
  const totalRealisasi = rekap.reduce(
    (a, r) => a + (Number(r.total_realisasi) || 0),
    0
  );
  const persenNasional =
    totalPagu > 0 ? Math.round((totalRealisasi / totalPagu) * 10000) / 100 : 0;

  const columns = [
    {
      title: "NO",
      key: "no",
      width: 60,
      render: (_, __, index) => index + 1,
    },
    {
      title: "KODE SATKER",
      dataIndex: "kode_satker",
      key: "kode_satker",
      width: 120,
    },
    {
      title: "NAMA SATKER",
      dataIndex: "deskripsi_satker",
      key: "deskripsi_satker",
    },
    {
      title: "PAGU",
      dataIndex: "total_pagu",
      key: "total_pagu",
      align: "right",
      render: (v) => formatRupiah(v),
      sorter: (a, b) => a.total_pagu - b.total_pagu,
    },
    {
      title: "REALISASI",
      dataIndex: "total_realisasi",
      key: "total_realisasi",
      align: "right",
      render: (v) => formatRupiah(v),
      sorter: (a, b) => a.total_realisasi - b.total_realisasi,
    },
    {
      title: "SISA",
      dataIndex: "total_sisa",
      key: "total_sisa",
      align: "right",
      render: (v) => formatRupiah(v),
    },
    {
      title: "% REALISASI",
      dataIndex: "persen_realisasi",
      key: "persen_realisasi",
      width: 160,
      render: (v) => (
        <Progress
          percent={v}
          size="small"
          status={v >= 100 ? "success" : "active"}
        />
      ),
      sorter: (a, b) => a.persen_realisasi - b.persen_realisasi,
      defaultSortOrder: "descend",
    },
    // {
    //   title: "JML BARIS",
    //   dataIndex: "jumlah_baris",
    //   key: "jumlah_baris",
    //   width: 100,
    //   align: "center",
    // },
  ];

  const rincianColumns = [
    {
      title: "URAIAN",
      key: "uraian",
      render: (_, row) => (
        <span>
          <Text code style={{ marginRight: 8 }}>
            {row.kode}
          </Text>
          {row.nama}
        </span>
      ),
    },
    {
      title: "PAGU",
      dataIndex: "pagu",
      key: "pagu",
      align: "right",
      width: 160,
      render: (v) => formatRupiah(v),
    },
    {
      title: "REALISASI",
      dataIndex: "realisasi",
      key: "realisasi",
      align: "right",
      width: 160,
      render: (v) => formatRupiah(v),
    },
    {
      title: "% REALISASI",
      dataIndex: "persen_realisasi",
      key: "persen_realisasi",
      width: 140,
      render: (v) => (
        <Progress percent={v} size="small" status={v >= 100 ? "success" : "active"} />
      ),
    },
  ];

  return (
    <>
      <div className="tabled">
        <Row gutter={[24, 0]}>
          <Col xs={24}>
            <Card
              bordered={false}
              className="criclebox tablespace mb-24"
              title="Upload Data Realisasi SPM"
            >
              <Text type="secondary">
                Upload file hasil export "Realisasi FA Berdasarkan SP2D" (.xlsx)
                dari SAKTI. Bulan & tahun anggaran dicatat otomatis sesuai
                tanggal upload.
              </Text>

              <div className="uploadfile pb-15 shadow-none" style={{ marginTop: 16 }}>
                <Upload
                  customRequest={handleUpload}
                  accept=".xlsx,.xls"
                  showUploadList={false}
                  disabled={uploading}
                >
                  <Button
                    type="dashed"
                    className="ant-full-box"
                    icon={<ToTopOutlined />}
                    loading={uploading}
                  >
                    {uploading ? "Mengunggah & memproses..." : "Klik untuk Upload Excel"}
                  </Button>
                </Upload>
              </div>

              {lastUpload && (
                <Alert
                  style={{ marginTop: 16 }}
                  type="success"
                  showIcon
                  message={`Berhasil mengimpor ${lastUpload.total_baris} baris data (periode ${lastUpload.bulan}/${lastUpload.tahun_anggaran})`}
                />
              )}
            </Card>

            <Card
              bordered={false}
              className="criclebox tablespace mb-24"
              title="Rekap Realisasi per Satker"
              extra={
                <Space>
                  <Select
                    allowClear
                    placeholder="Semua Bulan"
                    style={{ width: 140 }}
                    value={filterBulan}
                    onChange={setFilterBulan}
                  >
                    {BULAN_OPTIONS.map((b) => (
                      <Option key={b.value} value={b.value}>
                        {b.label}
                      </Option>
                    ))}
                  </Select>
                  <Select
                    allowClear
                    placeholder="Semua Tahun"
                    style={{ width: 120 }}
                    value={filterTahun}
                    onChange={setFilterTahun}
                  >
                    {tahunOptions.map((y) => (
                      <Option key={y} value={y}>
                        {y}
                      </Option>
                    ))}
                  </Select>
                  <Button icon={<ReloadOutlined />} onClick={loadRekap}>
                    Refresh
                  </Button>
                </Space>
              }
            >
              {error && (
                <Alert
                  style={{ marginBottom: 16 }}
                  type="error"
                  showIcon
                  message={error}
                />
              )}

              <Row gutter={[24, 24]} style={{ marginBottom: 16 }}>
                <Col xs={24} sm={8}>
                  <Card bordered={false} className="criclebox">
                    <Statistic
                      title="Total Pagu"
                      value={formatRupiah(totalPagu)}
                    />
                  </Card>
                </Col>
                <Col xs={24} sm={8}>
                  <Card bordered={false} className="criclebox">
                    <Statistic
                      title="Total Realisasi"
                      value={formatRupiah(totalRealisasi)}
                    />
                  </Card>
                </Col>
                <Col xs={24} sm={8}>
                  <Card bordered={false} className="criclebox">
                    <Statistic
                      title="% Realisasi Nasional"
                      value={persenNasional}
                      suffix="%"
                    />
                  </Card>
                </Col>
              </Row>

              <Text type="secondary" style={{ display: "block", marginBottom: 8 }}>
                Klik tanda panah di awal baris untuk membuka rincian Program →
                Kegiatan → KRO → RO → Komponen satker tersebut.
              </Text>

              <div className="table-responsive">
                <Table
                  columns={columns}
                  dataSource={rekap}
                  rowKey="kode_satker"
                  loading={loadingRekap}
                  pagination={{ pageSize: 10 }}
                  className="ant-border-space"
                  expandable={{
                    expandedRowKeys: expandedKeys,
                    onExpand: handleExpandSatker,
                    expandedRowRender: (row) => {
                      if (rincianLoadingKey === row.kode_satker) {
                        return (
                          <div style={{ textAlign: "center", padding: 24 }}>
                            <Spin size="small" /> Memuat rincian...
                          </div>
                        );
                      }
                      const data = rincianCache[row.kode_satker];
                      if (!data || data.length === 0) {
                        return (
                          <Empty
                            image={Empty.PRESENTED_IMAGE_SIMPLE}
                            description="Tidak ada rincian untuk satker/periode ini"
                          />
                        );
                      }
                      return (
                        <Table
                          columns={rincianColumns}
                          dataSource={data}
                          rowKey="key"
                          pagination={false}
                          size="small"
                          expandable={{ childrenColumnName: "children" }}
                        />
                      );
                    },
                  }}
                />
              </div>
            </Card>
          </Col>
        </Row>
      </div>
    </>
  );
}

export default SpmUpload;