import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, CheckCircle2, History, PlusCircle, RefreshCw, Search, X } from "lucide-react";
import "../css/Inventory_Transactions.css";

const API_BASE_URL = "http://localhost:8000";
const ALL_CATEGORIES = "ALL";
const EMPTY_MEMO_MESSAGE = "처리 사유 / 비고 입력란을 작성하세요.";
const VISIBLE_ROW_LIMIT = 10;

const TYPE_FILTER_OPTIONS = [
  { value: "ALL", label: "전체" },
  { value: "IN", label: "입고" },
  { value: "OUT", label: "출고 / 판매" },
  { value: "ADJUST", label: "재고 조정" },
];

const TYPE_DISPLAY_LABELS = {
  IN: "입고 (IN)",
  OUT: "출고 / 판매 (OUT)",
  ADJUST: "재고 조정 (ADJUST)",
};

const PO_STATUS_OPTIONS = [
  { value: "PENDING", label: "대기중 (PENDING)" },
  { value: "APPROVED", label: "승인됨 (APPROVED)" },
  { value: "COMPLETED", label: "입고완료 (COMPLETED)" },
];

const PO_STATUS_LABELS = {
  PENDING: { label: "대기중 (PENDING)", bg: "rgba(251, 191, 36, 0.16)", color: "#fbbf24" },
  APPROVED: { label: "승인됨 (APPROVED)", bg: "rgba(59, 130, 246, 0.16)", color: "#60a5fa" },
  COMPLETED: { label: "입고완료 (COMPLETED)", bg: "rgba(52, 211, 153, 0.16)", color: "#34d399" },
};

export default function InventoryManagementHub({
  currentUserName,
  currentUserId,
  onAfterSubmit,
}) {
  // --- [0] 로그인한 사용자 정보 ---
  const loginUserId = Number(currentUserId);
  const hasLoginUser = Number.isFinite(loginUserId) && loginUserId > 0;

  // --- [1] 신규 물품 등록 관련 State ---
  const [submittingItem, setSubmittingItem] = useState(false);
  const [itemFormData, setItemFormData] = useState({
    item_id: "",
    category: "Apparel",
    zone: "A",
    unit_price: "",
    storage_location_id: "",
    holding_cost_per_unit_day: "",
    handling_cost_per_unit: "",
    initial_stock: "",
    reorder_point: "",
  });

  const handleItemFormChange = (e) => {
    const { name, value } = e.target;
    setItemFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // --- [2] 입출고 및 발주 요청 현황 State ---
  const [items, setItems] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submittingTx, setSubmittingTx] = useState(false);
  const [updatingPoId, setUpdatingPoId] = useState(null);
  const [poStatusFeedback, setPoStatusFeedback] = useState(null);

  const [showOverflowTx, setShowOverflowTx] = useState(false);
  const [showOverflowPo, setShowOverflowPo] = useState(false);

  const [selectedCategory, setSelectedCategory] = useState(ALL_CATEGORIES);
  const [itemId, setItemId] = useState("");
  const [transactionType, setTransactionType] = useState("OUT");
  const [quantity, setQuantity] = useState(0);
  const [memo, setMemo] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [feedback, setFeedback] = useState(null);

  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (!poStatusFeedback) return;

    const timer = setTimeout(() => {
      setPoStatusFeedback(null);
    }, 30000);

    return () => clearTimeout(timer);
  }, [poStatusFeedback]);

  const loadData = useCallback(async ({ resetInputs = false } = {}) => {
    setLoading(true);
    try {
      const [itemsRes, txRes, poRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/items/`),
        fetch(`${API_BASE_URL}/api/transactions`),
        fetch(`${API_BASE_URL}/api/transactions/purchase-orders`),
      ]);

      if (!itemsRes.ok) {
        throw new Error("품목 재고 목록을 불러오지 못했습니다.");
      }
      if (!txRes.ok) {
        throw new Error("입출고 내역을 불러오지 못했습니다.");
      }

      const itemsData = await itemsRes.json();
      const txData = await txRes.json();
      const poData = poRes.ok ? await poRes.json() : [];

      setItems(itemsData);
      setTransactions(txData);
      setPurchaseOrders(Array.isArray(poData) ? poData : []);
      setFeedback((prev) => (prev?.type === "error" ? null : prev));

      if (resetInputs) {
        setTransactionType("OUT");
        setQuantity(0);
        setMemo("");
        setTypeFilter("ALL");
        setSelectedCategory(ALL_CATEGORIES);
        setSearchQuery("");
        setPoStatusFeedback(null);
        setShowOverflowTx(false);
        setShowOverflowPo(false);
        const sortedAll = [...itemsData].sort(
          (a, b) =>
            (Number(b.stock_level) || 0) - (Number(a.stock_level) || 0) ||
            String(a.item_id).localeCompare(String(b.item_id))
        );
        setItemId(sortedAll.length > 0 ? sortedAll[0].item_id : "");
      } else if (itemsData.length > 0) {
        const categoryList = Array.from(
          new Set(itemsData.map((it) => it.category || "General"))
        );
        setSelectedCategory((prev) =>
          prev === ALL_CATEGORIES || categoryList.includes(prev)
            ? prev
            : ALL_CATEGORIES
        );
      }
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err.message ||
          "DB 데이터를 불러오지 못했습니다. 백엔드 서버와 DB 테이블 상태를 확인해 주세요.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData({ resetInputs: false });
  }, [loadData]);

  const handleRefresh = useCallback(() => {
    loadData({ resetInputs: true });
  }, [loadData]);

  // --- [3] 신규 물품 등록 Submit 핸들러 ---
  const handleItemSubmit = async (e) => {
    e.preventDefault();
    setSubmittingItem(true);
    try {
      const payload = {
        item_id: itemFormData.item_id.trim(),
        category: itemFormData.category,
        zone: itemFormData.zone,
        storage_location_id: itemFormData.storage_location_id.trim() || null,
        unit_price: Number(itemFormData.unit_price),
        holding_cost_per_unit_day: Number(itemFormData.holding_cost_per_unit_day || 0),
        handling_cost_per_unit: Number(itemFormData.handling_cost_per_unit || 0),
        stock_level: Number(itemFormData.initial_stock),
        reorder_point: Number(itemFormData.reorder_point),
      };

      const response = await fetch(`${API_BASE_URL}/api/items/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const resData = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(resData.detail || "물품 등록에 실패했습니다.");
      }

      alert(`[ID: ${payload.item_id}] 신규 물품이 성공적으로 등록되었습니다!`);

      setItemFormData({
        item_id: "",
        category: "Apparel",
        zone: "A",
        unit_price: "",
        storage_location_id: "",
        holding_cost_per_unit_day: "",
        handling_cost_per_unit: "",
        initial_stock: "",
        reorder_point: "",
      });

      loadData({ resetInputs: false });
    } catch (error) {
      alert(error.message || "오류가 발생했습니다.");
    } finally {
      setSubmittingItem(false);
    }
  };

  // --- [4] 발주 상태 변경 핸들러 ---
  const handlePurchaseOrderStatusChange = async (orderId, nextStatus) => {
    if (!orderId || !nextStatus) return;
    setUpdatingPoId(orderId);
    setPoStatusFeedback(null);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/transactions/purchase-orders/${orderId}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: nextStatus,
            user_id: hasLoginUser ? loginUserId : null,
          }),
        }
      );

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail || "발주 상태 변경에 실패했습니다.");
      }

      setPurchaseOrders((prev) =>
        prev.map((po) =>
          po.order_id === orderId ? { ...po, status: data.status } : po
        )
      );

      if (data.updated_stock != null && data.item_id) {
        setItems((prev) =>
          prev.map((it) =>
            it.item_id === data.item_id
              ? { ...it, stock_level: Number(data.updated_stock) }
              : it
          )
        );
      }

      if (data.new_transaction) {
        setTransactions((prev) => [...prev, data.new_transaction]);
      }

      setPoStatusFeedback({
        type: "success",
        text:
          data.updated_stock != null
            ? `PO-${orderId} 상태가 ${data.status}(으)로 변경되고 ${data.item_id} 재고(${data.updated_stock}개)가 입고 반영되었습니다.`
            : `PO-${orderId} 상태가 ${data.status}(으)로 변경되었습니다.`,
      });
    } catch (err) {
      setPoStatusFeedback({
        type: "error",
        text: err.message || "발주 상태 변경 중 오류가 발생했습니다.",
      });
    } finally {
      setUpdatingPoId(null);
    }
  };

  // --- 입출고 관련 연산 및 핸들러 ---
  const categories = useMemo(() => {
    return Array.from(new Set(items.map((item) => item.category || "General")));
  }, [items]);

  const itemCategoryMap = useMemo(() => {
    const map = new Map();
    items.forEach((item) => {
      if (item.item_id) {
        map.set(item.item_id, item.category || "General");
      }
    });
    return map;
  }, [items]);

  const sortedCategoryItems = useMemo(() => {
    if (items.length === 0) return [];
    const targetItems =
      selectedCategory === ALL_CATEGORIES
        ? items
        : items.filter((item) => (item.category || "General") === selectedCategory);

    return [...targetItems].sort(
      (a, b) =>
        (Number(b.stock_level) || 0) - (Number(a.stock_level) || 0) ||
        String(a.item_id).localeCompare(String(b.item_id))
    );
  }, [items, selectedCategory]);

  const top10CategoryItems = useMemo(
    () => sortedCategoryItems.slice(0, 10),
    [sortedCategoryItems]
  );

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const pool =
      selectedCategory === ALL_CATEGORIES
        ? items
        : items.filter((item) => (item.category || "General") === selectedCategory);

    const sorted = [...pool].sort(
      (a, b) =>
        (Number(b.stock_level) || 0) - (Number(a.stock_level) || 0) ||
        String(a.item_id).localeCompare(String(b.item_id))
    );

    if (!q) {
      return sorted.slice(0, 15);
    }

    return sorted
      .filter((item) => {
        const idMatch = String(item.item_id || "")
          .toLowerCase()
          .includes(q);
        const catMatch = String(item.category || "")
          .toLowerCase()
          .includes(q);
        return idMatch || catMatch;
      })
      .slice(0, 30);
  }, [items, searchQuery, selectedCategory]);

  useEffect(() => {
    if (!searchQuery.trim()) return;
    if (searchResults.length > 0) {
      setItemId(searchResults[0].item_id);
    }
  }, [searchQuery, searchResults]);

  useEffect(() => {
    if (searchQuery.trim()) return;
    if (top10CategoryItems.length === 0) {
      setItemId("");
      return;
    }
    setItemId((prev) => {
      const existsInTop10 = top10CategoryItems.some((it) => it.item_id === prev);
      return existsInTop10 ? prev : top10CategoryItems[0].item_id;
    });
  }, [top10CategoryItems, searchQuery]);

  const selectedItem = useMemo(() => {
    if (!itemId) return top10CategoryItems[0] || null;
    return (
      items.find((item) => item.item_id === itemId) ||
      top10CategoryItems[0] ||
      null
    );
  }, [items, top10CategoryItems, itemId]);

  const itemSelectOptions = useMemo(() => {
    if (!selectedItem) return top10CategoryItems;
    const alreadyIncluded = top10CategoryItems.some(
      (it) => it.item_id === selectedItem.item_id
    );
    return alreadyIncluded
      ? top10CategoryItems
      : [selectedItem, ...top10CategoryItems];
  }, [top10CategoryItems, selectedItem]);

  const currentStock = selectedItem ? Number(selectedItem.stock_level) || 0 : 0;
  const rawSafetyStock =
    selectedItem?.safety_stock ?? selectedItem?.min_stock ?? null;
  const hasSafetyStock =
    rawSafetyStock !== null &&
    rawSafetyStock !== undefined &&
    Number.isFinite(Number(rawSafetyStock));
  const safetyStock = hasSafetyStock ? Number(rawSafetyStock) : null;

  const stockStatus = useMemo(() => {
    if (!selectedItem) return null;
    if (currentStock <= 0) {
      return {
        label: "품절",
        bg: "rgba(248, 113, 113, 0.16)",
        color: "#f87171",
        border: "rgba(248, 113, 113, 0.45)",
      };
    }
    if (hasSafetyStock && currentStock < safetyStock) {
      return {
        label: "안전재고 부족",
        bg: "rgba(251, 191, 36, 0.16)",
        color: "#fbbf24",
        border: "rgba(251, 191, 36, 0.45)",
      };
    }
    return {
      label: "정상",
      bg: "rgba(52, 211, 153, 0.16)",
      color: "#34d399",
      border: "rgba(52, 211, 153, 0.45)",
    };
  }, [selectedItem, currentStock, hasSafetyStock, safetyStock]);

  const numericQuantity = Number(quantity);
  const isOutExceeded =
    Boolean(selectedItem) &&
    transactionType === "OUT" &&
    Number.isFinite(numericQuantity) &&
    numericQuantity > currentStock;

  // --- 최근 입출고 내역: 최신순 정렬 후 상위 10개 노출 + 10개 초과분 보관 확인 ---
  const sortedFilteredTransactions = useMemo(() => {
    const base =
      typeFilter === "ALL"
        ? transactions
        : transactions.filter((row) => row.transaction_type === typeFilter);

    return [...base].sort((a, b) => {
      if (a.transaction_id != null && b.transaction_id != null) {
        return Number(b.transaction_id) - Number(a.transaction_id);
      }
      return 0;
    });
  }, [transactions, typeFilter]);

  const visibleTransactions = useMemo(
    () => sortedFilteredTransactions.slice(0, VISIBLE_ROW_LIMIT),
    [sortedFilteredTransactions]
  );

  const overflowTransactions = useMemo(
    () => sortedFilteredTransactions.slice(VISIBLE_ROW_LIMIT),
    [sortedFilteredTransactions]
  );

  // --- 발주 요청 현황: 최신순 정렬 후 상위 10개 노출 + 10개 초과분 보관 확인 ---
  const sortedPurchaseOrders = useMemo(() => {
    return [...purchaseOrders].sort((a, b) => {
      if (a.order_id != null && b.order_id != null) {
        return Number(b.order_id) - Number(a.order_id);
      }
      return 0;
    });
  }, [purchaseOrders]);

  const visiblePurchaseOrders = useMemo(
    () => sortedPurchaseOrders.slice(0, VISIBLE_ROW_LIMIT),
    [sortedPurchaseOrders]
  );

  const overflowPurchaseOrders = useMemo(
    () => sortedPurchaseOrders.slice(VISIBLE_ROW_LIMIT),
    [sortedPurchaseOrders]
  );

  useEffect(() => {
    if (overflowTransactions.length === 0) setShowOverflowTx(false);
  }, [overflowTransactions.length]);

  useEffect(() => {
    if (overflowPurchaseOrders.length === 0) setShowOverflowPo(false);
  }, [overflowPurchaseOrders.length]);

  const handleQuantityChange = (e) => {
    const raw = e.target.value;
    if (raw === "") {
      setQuantity(0);
      return;
    }
    const parsed = Number(raw);
    setQuantity(Number.isFinite(parsed) ? parsed : 0);
  };

  const handleSelectSearchedItem = (targetItem) => {
    if (!targetItem) return;
    setItemId(targetItem.item_id);
    if (
      selectedCategory !== ALL_CATEGORIES &&
      (targetItem.category || "General") !== selectedCategory
    ) {
      setSelectedCategory(targetItem.category || "General");
    }
  };

  const handleTransactionSubmit = async (e) => {
    e.preventDefault();
    const trimmedMemo = memo.trim();

    if (!hasLoginUser) {
      setFeedback({
        type: "error",
        text: "로그인 정보를 확인할 수 없습니다. 다시 로그인해 주세요.",
      });
      return;
    }

    if (!selectedItem) {
      setFeedback({ type: "error", text: "대상 품목을 선택해 주세요." });
      return;
    }

    if (!Number.isFinite(numericQuantity) || numericQuantity <= 0) {
      setFeedback({ type: "error", text: "변동 수량은 1 이상 입력해 주세요." });
      return;
    }

    if (!trimmedMemo) {
      setFeedback({ type: "error", text: EMPTY_MEMO_MESSAGE });
      return;
    }

    if (isOutExceeded) {
      setFeedback({
        type: "error",
        text: `최대 출고 가능 수량은 ${currentStock}개입니다. ${numericQuantity}개 출고는 불가하며, 실재고 조정이 필요하면 거래 유형을 ADJUST(재고 조정)로 변경해 주세요.`,
      });
      return;
    }

    setSubmittingTx(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/transactions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          item_id: selectedItem.item_id,
          transaction_type: transactionType,
          quantity: numericQuantity,
          memo: trimmedMemo,
          user_id: loginUserId,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "입출고 처리에 실패했습니다.");
      }

      const updatedStock = Number(data.updated_stock);

      setItems((prev) =>
        prev.map((item) =>
          item.item_id === selectedItem.item_id
            ? { ...item, stock_level: updatedStock }
            : item
        )
      );

      const newRow = {
        transaction_id: data.transaction_id,
        item_id: data.item_id,
        category: data.category || selectedItem.category || "General",
        transaction_type: data.transaction_type,
        quantity: data.quantity,
        memo: data.memo,
        user_id: data.user_id ?? loginUserId,
        user_name: data.user_name || currentUserName,
      };

      setTransactions((prev) => [...prev, newRow]);

      onAfterSubmit?.({
        transaction: newRow,
        updatedStock,
      });

      setFeedback({
        type: "success",
        text: `${selectedItem.item_id} (${transactionType} ${numericQuantity}개) 기록 완료 · 현재고 ${updatedStock}개 반영`,
      });
      setMemo("");
    } catch (err) {
      setFeedback({
        type: "error",
        text: err.message || "입출고 등록 중 오류가 발생했습니다.",
      });
    } finally {
      setSubmittingTx(false);
    }
  };

  const getTypeBadgeClass = (type) => {
    if (type === "IN") return "inv-tx-type-badge inv-tx-type-badge--in";
    if (type === "ADJUST") return "inv-tx-type-badge inv-tx-type-badge--adjust";
    return "inv-tx-type-badge inv-tx-type-badge--out";
  };

  const getTypeBadgeLabel = (type) => {
    if (!type) return "-";
    return TYPE_DISPLAY_LABELS[type] || type;
  };

  const getPoStatusStyle = (status) => {
    const key = String(status || "PENDING").toUpperCase();
    return (
      PO_STATUS_LABELS[key] || {
        label: key,
        bg: "rgba(148, 163, 184, 0.16)",
        color: "#cbd5e1",
      }
    );
  };

  const formatItemWithCategory = (row) => {
    if (!row?.item_id) return "-";
    const cat = row.category || itemCategoryMap.get(row.item_id);
    return cat ? `${row.item_id} (${cat})` : row.item_id;
  };

  return (
    <div className="inv-tx-layout">
      {/* ================= 3개 카드 가로 한 줄(3열) 배치 ================= */}
      <div
        className="inv-tx-top-row"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, 1fr)",
          gap: "20px",
          alignItems: "stretch",
        }}
      >
        {/* 1. 품목 검색 카드 */}
        <section className="inv-tx-card" style={{ height: "100%", justifyContent: "space-between" }}>
          <div>
            <div className="inv-tx-header" style={{ marginBottom: "12px" }}>
              <div className="inv-tx-icon-box">
                <Search size={19} />
              </div>
              <div style={{ flex: 1 }}>
                <h2 className="inv-tx-title">품목 검색</h2>
              </div>
            </div>

            <div style={{ display: "flex", gap: "8px", marginBottom: "10px" }}>
              <div style={{ position: "relative", flex: 1 }}>
                <input
                  type="text"
                  className="inv-tx-input"
                  placeholder="품목 ID 또는 카테고리 검색"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  disabled={loading || items.length === 0}
                  style={{ width: "100%", paddingRight: searchQuery ? "32px" : "12px" }}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="검색어 지우기"
                    style={{
                      position: "absolute",
                      right: "8px",
                      top: "50%",
                      transform: "translateY(-50%)",
                      background: "none",
                      border: "none",
                      color: "#94a3b8",
                      cursor: "pointer",
                      display: "inline-flex",
                      padding: "2px",
                    }}
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "flex-end",
                gap: "8px",
                flexWrap: "wrap",
                marginBottom: "10px",
                fontSize: "0.78rem",
                color: "#94a3b8",
              }}
            >
              <span>
                {searchQuery.trim()
                  ? `검색 결과 ${searchResults.length}건`
                  : `상위 ${searchResults.length}개 표시`}
              </span>
            </div>
          </div>

          <div
            style={{
              maxHeight: "270px",
              overflowY: "auto",
              display: "flex",
              flexDirection: "column",
              gap: "6px",
              paddingRight: "2px",
              marginTop: "4px",
            }}
          >
            {loading ? (
              <div style={{ color: "#94a3b8", fontSize: "0.85rem", padding: "16px 4px" }}>
                품목 목록을 불러오는 중...
              </div>
            ) : searchResults.length === 0 ? (
              <div style={{ color: "#94a3b8", fontSize: "0.85rem", padding: "16px 4px" }}>
                일치하는 품목이 없습니다.
              </div>
            ) : (
              searchResults.map((item) => {
                const isSelected = selectedItem?.item_id === item.item_id;
                const itemStock = Number(item.stock_level) || 0;
                return (
                  <button
                    key={item.item_id}
                    type="button"
                    onClick={() => handleSelectSearchedItem(item)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "10px",
                      width: "100%",
                      textAlign: "left",
                      padding: "8px 10px",
                      borderRadius: "8px",
                      border: isSelected
                        ? "1px solid #34d399"
                        : "1px solid rgba(148, 163, 184, 0.2)",
                      background: isSelected
                        ? "rgba(52, 211, 153, 0.12)"
                        : "rgba(15, 23, 42, 0.4)",
                      color: "inherit",
                      cursor: "pointer",
                      fontSize: "0.82rem",
                    }}
                  >
                    <div>
                      <strong>{item.item_id}</strong>{" "}
                      <span style={{ color: "#94a3b8" }}>
                        ({item.category || "General"})
                      </span>
                    </div>
                    <span
                      style={{
                        fontWeight: 600,
                        color: itemStock <= 0 ? "#f87171" : "#e2e8f0",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {itemStock}개
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* 2. 입출고 및 재고 조정 카드 */}
        <section className="inv-tx-card" style={{ height: "100%", justifyContent: "space-between" }}>
          <div>
            <div className="inv-tx-header" style={{ marginBottom: "12px" }}>
              <div className="inv-tx-icon-box">
                <ArrowLeftRight size={19} />
              </div>
              <div style={{ flex: 1 }}>
                <h2 className="inv-tx-title">입출고 및 재고 조정</h2>
              </div>
              <button
                type="button"
                onClick={handleRefresh}
                disabled={loading || submittingTx}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                  padding: "4px 8px",
                  borderRadius: "6px",
                  border: "1px solid #334155",
                  background: "transparent",
                  color: "inherit",
                  cursor: "pointer",
                  fontSize: "0.75rem",
                }}
              >
                <RefreshCw size={12} />
                새로고침
              </button>
            </div>

            <form id="tx-adjust-form" className="inv-tx-form" onSubmit={handleTransactionSubmit} noValidate style={{ gap: "10px" }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  fontSize: "0.78rem",
                  color: "#cbd5e1",
                  padding: "6px 10px",
                  borderRadius: "6px",
                  background: "rgba(15, 23, 42, 0.45)",
                  border: "1px solid rgba(148, 163, 184, 0.2)",
                }}
              >
                <span>담당자</span>
                {hasLoginUser ? (
                  <strong>
                    {currentUserName || "-"} (ID: {loginUserId})
                  </strong>
                ) : (
                  <strong style={{ color: "#f87171" }}>로그인 정보 없음</strong>
                )}
              </div>

              <div className="inv-tx-row-2">
                <div className="inv-tx-field">
                  <label className="inv-tx-label" htmlFor="tx-category-select">
                    카테고리 선택
                  </label>
                  <select
                    id="tx-category-select"
                    className="inv-tx-select"
                    value={selectedCategory}
                    onChange={(e) => setSelectedCategory(e.target.value)}
                    disabled={loading || categories.length === 0}
                  >
                    {categories.length === 0 ? (
                      <option value="">카테고리 없음</option>
                    ) : (
                      <>
                        <option value={ALL_CATEGORIES}>전체 (ALL)</option>
                        {categories.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </>
                    )}
                  </select>
                </div>

                <div className="inv-tx-field">
                  <label className="inv-tx-label" htmlFor="tx-item-select">
                    대상 품목 (상위 10개)
                  </label>
                  <select
                    id="tx-item-select"
                    className="inv-tx-select"
                    value={selectedItem?.item_id || ""}
                    onChange={(e) => setItemId(e.target.value)}
                    disabled={loading || itemSelectOptions.length === 0}
                  >
                    {itemSelectOptions.length === 0 ? (
                      <option value="">품목 없음</option>
                    ) : (
                      itemSelectOptions.map((item) => (
                        <option key={item.item_id} value={item.item_id}>
                          {item.item_id} ({item.stock_level}개)
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              {selectedItem && stockStatus && (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    fontSize: "0.78rem",
                    color: "#cbd5e1",
                    padding: "6px 10px",
                    borderRadius: "6px",
                    background: "rgba(15, 23, 42, 0.45)",
                    border: "1px solid rgba(148, 163, 184, 0.2)",
                  }}
                >
                  <span>
                    현재고: <strong>{currentStock}개</strong>
                  </span>
                  <span
                    style={{
                      padding: "2px 6px",
                      borderRadius: "9999px",
                      fontSize: "0.68rem",
                      fontWeight: 600,
                      background: stockStatus.bg,
                      color: stockStatus.color,
                      border: `1px solid ${stockStatus.border}`,
                    }}
                  >
                    {stockStatus.label}
                  </span>
                </div>
              )}

              <div className="inv-tx-row-2">
                <div className="inv-tx-field">
                  <label className="inv-tx-label" htmlFor="tx-type-select">
                    거래 유형
                  </label>
                  <select
                    id="tx-type-select"
                    className="inv-tx-select"
                    value={transactionType}
                    onChange={(e) => setTransactionType(e.target.value)}
                  >
                    <option value="OUT">출고/판매 (OUT)</option>
                    <option value="IN">입고 (IN)</option>
                    <option value="ADJUST">조정 (ADJUST)</option>
                  </select>
                </div>

                <div className="inv-tx-field">
                  <label className="inv-tx-label" htmlFor="tx-qty-input">
                    변동 수량
                  </label>
                  <input
                    id="tx-qty-input"
                    type="number"
                    min={0}
                    step={1}
                    className="inv-tx-input"
                    value={quantity}
                    onFocus={() => {
                      if (quantity === 0) setQuantity("");
                    }}
                    onBlur={() => {
                      if (quantity === "" || Number.isNaN(Number(quantity))) setQuantity(0);
                    }}
                    onChange={handleQuantityChange}
                  />
                </div>
              </div>

              <div className="inv-tx-field">
                <label className="inv-tx-label" htmlFor="tx-memo-input">
                  처리 사유 / 비고
                </label>
                <input
                  id="tx-memo-input"
                  type="text"
                  className="inv-tx-input"
                  placeholder="예: B2B 정기 거래처 출고"
                  value={memo}
                  onChange={(e) => {
                    setMemo(e.target.value);
                    if (feedback?.type === "error" && feedback?.text === EMPTY_MEMO_MESSAGE) {
                      setFeedback(null);
                    }
                  }}
                />
              </div>

              {feedback && (
                <div
                  className={`inv-tx-feedback ${
                    feedback.type === "success"
                      ? "inv-tx-feedback--success"
                      : "inv-tx-feedback--error"
                  }`}
                  style={{ fontSize: "0.78rem", padding: "6px 8px" }}
                >
                  <span>{feedback.text}</span>
                </div>
              )}
            </form>
          </div>

          <div style={{ marginTop: "12px" }}>
            <button
              type="submit"
              form="tx-adjust-form"
              className="inv-tx-submit-btn"
              disabled={submittingTx || loading || !selectedItem || !hasLoginUser}
            >
              <CheckCircle2 size={16} />
              {submittingTx ? "반영 중..." : "입출고 내역 기록 및 재고 반영"}
            </button>
          </div>
        </section>

        {/* 3. 신규 물품 등록 카드 */}
        <section className="inv-tx-card" style={{ height: "100%", justifyContent: "space-between" }}>
          <div>
            <div className="inv-tx-header" style={{ marginBottom: "12px" }}>
              <div className="inv-tx-icon-box" style={{ background: "rgba(16, 185, 129, 0.14)", color: "#34d399" }}>
                <PlusCircle size={19} />
              </div>
              <div style={{ flex: 1 }}>
                <h2 className="inv-tx-title">신규 물품 등록</h2>
              </div>
            </div>

            <form id="new-item-form" onSubmit={handleItemSubmit} className="inv-tx-form" style={{ gap: "8px" }}>
              <div className="inv-tx-row-2">
                <div className="inv-tx-field">
                  <label className="inv-tx-label">품목 코드 *</label>
                  <input
                    type="text"
                    name="item_id"
                    placeholder="예: 001"
                    value={itemFormData.item_id}
                    onChange={handleItemFormChange}
                    className="inv-tx-input"
                    required
                  />
                </div>

                <div className="inv-tx-field">
                  <label className="inv-tx-label">카테고리 *</label>
                  <select
                    name="category"
                    value={itemFormData.category}
                    onChange={handleItemFormChange}
                    className="inv-tx-select"
                    required
                  >
                    <option value="Apparel">Apparel</option>
                    <option value="Automotive">Automotive</option>
                    <option value="Electronics">Electronics</option>
                    <option value="Groceries">Groceries</option>
                    <option value="Pharma">Pharma</option>
                  </select>
                </div>
              </div>

              <div className="inv-tx-row-2">
                <div className="inv-tx-field">
                  <label className="inv-tx-label">보관 구역 *</label>
                  <select
                    name="zone"
                    value={itemFormData.zone}
                    onChange={handleItemFormChange}
                    className="inv-tx-select"
                    required
                  >
                    <option value="A">A (냉장/항온)</option>
                    <option value="B">B (일반 상온)</option>
                    <option value="C">C (대형 중량물)</option>
                    <option value="D">D (위험물/보안)</option>
                  </select>
                </div>

                <div className="inv-tx-field">
                  <label className="inv-tx-label">상세 위치 *</label>
                  <input
                    type="text"
                    name="storage_location_id"
                    placeholder="예: LOC-A-01"
                    value={itemFormData.storage_location_id}
                    onChange={handleItemFormChange}
                    className="inv-tx-input"
                    required
                  />
                </div>
              </div>

              <div className="inv-tx-row-2">
                <div className="inv-tx-field">
                  <label className="inv-tx-label">판매 단가 *</label>
                  <input
                    type="number"
                    step="0.01"
                    name="unit_price"
                    placeholder="0"
                    value={itemFormData.unit_price}
                    onChange={handleItemFormChange}
                    className="inv-tx-input"
                    required
                  />
                </div>

                <div className="inv-tx-field">
                  <label className="inv-tx-label">초기 재고 *</label>
                  <input
                    type="number"
                    name="initial_stock"
                    placeholder="0"
                    value={itemFormData.initial_stock}
                    onChange={handleItemFormChange}
                    className="inv-tx-input"
                    required
                  />
                </div>
              </div>

              <div className="inv-tx-row-2">
                <div className="inv-tx-field">
                  <label className="inv-tx-label">일일 보관비 *</label>
                  <input
                    type="number"
                    step="0.01"
                    name="holding_cost_per_unit_day"
                    placeholder="예: 3"
                    value={itemFormData.holding_cost_per_unit_day}
                    onChange={handleItemFormChange}
                    className="inv-tx-input"
                    required
                  />
                </div>

                <div className="inv-tx-field">
                  <label className="inv-tx-label">핸들링 비용 *</label>
                  <input
                    type="number"
                    step="0.01"
                    name="handling_cost_per_unit"
                    placeholder="예: 4"
                    value={itemFormData.handling_cost_per_unit}
                    onChange={handleItemFormChange}
                    className="inv-tx-input"
                    required
                  />
                </div>
              </div>

              <div className="inv-tx-field">
                <label className="inv-tx-label">안전재고 *</label>
                <input
                  type="number"
                  name="reorder_point"
                  placeholder="10"
                  value={itemFormData.reorder_point}
                  onChange={handleItemFormChange}
                  className="inv-tx-input"
                  required
                />
              </div>
            </form>
          </div>

          <div style={{ marginTop: "12px" }}>
            <button
              type="submit"
              form="new-item-form"
              disabled={submittingItem}
              className="inv-tx-submit-btn"
            >
              <PlusCircle size={16} />
              {submittingItem ? "등록 중..." : "신규 물품 등록"}
            </button>
          </div>
        </section>
      </div>

      {/* ================= [4] 하단: 최근 입출고 내역 + 발주 요청 현황 ================= */}
      <div
        className="inv-tx-bottom-row"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
          gap: "20px",
          alignItems: "stretch",
          marginTop: "20px",
        }}
      >
        {/* 좌측: 최근 입출고 내역 (최신 10건 노출 + 밀려난 내역 확인) */}
        <section
          className="inv-tx-card"
          style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column" }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "8px",
              flexWrap: "wrap",
              marginBottom: "12px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              <h2 className="inv-tx-title" style={{ margin: 0 }}>
                최근 입출고 내역
              </h2>
              <span style={{ fontSize: "0.75rem", color: "#94a3b8" }}>
                최신 {visibleTransactions.length} / 전체 {sortedFilteredTransactions.length}건
              </span>
            </div>
            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
              {TYPE_FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setTypeFilter(opt.value)}
                  style={{
                    padding: "4px 10px",
                    borderRadius: "9999px",
                    border: "1px solid #334155",
                    background: typeFilter === opt.value ? "#334155" : "transparent",
                    color: "inherit",
                    fontSize: "0.78rem",
                    cursor: "pointer",
                  }}
                >
                  {opt.label}
                </button>
              ))}
              {overflowTransactions.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowOverflowTx((prev) => !prev)}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px",
                    padding: "4px 10px",
                    borderRadius: "9999px",
                    border: "1px solid rgba(96, 165, 250, 0.45)",
                    background: showOverflowTx ? "rgba(59, 130, 246, 0.22)" : "rgba(59, 130, 246, 0.1)",
                    color: "#93c5fd",
                    fontSize: "0.75rem",
                    cursor: "pointer",
                  }}
                >
                  <History size={12} />
                  {showOverflowTx ? "밀려난 내역 숨기기" : `밀려난 내역 보기 (${overflowTransactions.length}건)`}
                </button>
              )}
            </div>
          </div>

          <div className="inv-tx-table-wrap" style={{ overflowX: "auto" }}>
            <table className="inv-tx-table">
              <thead>
                <tr>
                  <th className="inv-tx-th">ID</th>
                  <th className="inv-tx-th">품목</th>
                  <th className="inv-tx-th">유형</th>
                  <th className="inv-tx-th">수량</th>
                  <th className="inv-tx-th">사유 (MEMO)</th>
                  <th className="inv-tx-th">담당자</th>
                </tr>
              </thead>
              <tbody>
                {visibleTransactions.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="inv-tx-td"
                      style={{ textAlign: "center", color: "#94a3b8", padding: "24px 12px" }}
                    >
                      표시할 입출고 내역이 없습니다.
                    </td>
                  </tr>
                ) : (
                  visibleTransactions.map((row, index) => (
                    <tr key={row.transaction_id ?? index}>
                      <td className="inv-tx-td">{row.transaction_id ?? index + 1}</td>
                      <td className="inv-tx-td">
                        <strong>{formatItemWithCategory(row)}</strong>
                      </td>
                      <td className="inv-tx-td">
                        <span className={getTypeBadgeClass(row.transaction_type)}>
                          {getTypeBadgeLabel(row.transaction_type)}
                        </span>
                      </td>
                      <td className="inv-tx-td">
                        <strong>{row.quantity}</strong>
                      </td>
                      <td className="inv-tx-td">{row.memo}</td>
                      <td className="inv-tx-td">{row.user_name || "-"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {showOverflowTx && overflowTransactions.length > 0 && (
            <div
              style={{
                marginTop: "12px",
                padding: "10px",
                borderRadius: "8px",
                border: "1px solid rgba(148, 163, 184, 0.25)",
                background: "rgba(15, 23, 42, 0.45)",
              }}
            >
              <div className="inv-tx-table-wrap" style={{ maxHeight: "220px", overflowY: "auto", overflowX: "auto" }}>
                <table className="inv-tx-table">
                  <thead>
                    <tr>
                      <th className="inv-tx-th">ID</th>
                      <th className="inv-tx-th">품목</th>
                      <th className="inv-tx-th">유형</th>
                      <th className="inv-tx-th">수량</th>
                      <th className="inv-tx-th">사유 (MEMO)</th>
                      <th className="inv-tx-th">담당자</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overflowTransactions.map((row, idx) => (
                      <tr key={`ov-tx-${row.transaction_id ?? idx}`}>
                        <td className="inv-tx-td">{row.transaction_id ?? idx + 11}</td>
                        <td className="inv-tx-td">{formatItemWithCategory(row)}</td>
                        <td className="inv-tx-td">{getTypeBadgeLabel(row.transaction_type)}</td>
                        <td className="inv-tx-td">{row.quantity}</td>
                        <td className="inv-tx-td">{row.memo}</td>
                        <td className="inv-tx-td">{row.user_name || "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>

        {/* 우측: 발주 요청 현황 (최신 10건 노출 + 밀려난 내역 확인) */}
        <section
          className="inv-tx-card"
          style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column" }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "8px",
              flexWrap: "wrap",
              marginBottom: "12px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              <h2 className="inv-tx-title" style={{ margin: 0 }}>
                발주 요청 현황 (purchase_orders)
              </h2>
              <span style={{ fontSize: "0.75rem", color: "#94a3b8" }}>
                최신 {visiblePurchaseOrders.length} / 전체 {sortedPurchaseOrders.length}건
              </span>
            </div>
            {overflowPurchaseOrders.length > 0 && (
              <button
                type="button"
                onClick={() => setShowOverflowPo((prev) => !prev)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                  padding: "4px 10px",
                  borderRadius: "9999px",
                  border: "1px solid rgba(96, 165, 250, 0.45)",
                  background: showOverflowPo ? "rgba(59, 130, 246, 0.22)" : "rgba(59, 130, 246, 0.1)",
                  color: "#93c5fd",
                  fontSize: "0.75rem",
                  cursor: "pointer",
                }}
              >
                <History size={12} />
                {showOverflowPo ? "밀려난 내역 숨기기" : `밀려난 내역 보기 (${overflowPurchaseOrders.length}건)`}
              </button>
            )}
          </div>

          {poStatusFeedback && (
            <div
              className={`inv-tx-feedback ${
                poStatusFeedback.type === "success"
                  ? "inv-tx-feedback--success"
                  : "inv-tx-feedback--error"
              }`}
              style={{ fontSize: "0.78rem", padding: "6px 8px", marginBottom: "10px" }}
            >
              <span>{poStatusFeedback.text}</span>
            </div>
          )}

          <div className="inv-tx-table-wrap" style={{ overflowX: "auto" }}>
            <table className="inv-tx-table">
              <thead>
                <tr>
                  <th className="inv-tx-th">발주번호</th>
                  <th className="inv-tx-th">품목</th>
                  <th className="inv-tx-th">요청수량</th>
                  <th className="inv-tx-th">상태</th>
                  <th className="inv-tx-th">상태 변경</th>
                  <th className="inv-tx-th">등록한 담당자</th>
                </tr>
              </thead>
              <tbody>
                {visiblePurchaseOrders.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="inv-tx-td"
                      style={{ textAlign: "center", color: "#94a3b8", padding: "24px 12px" }}
                    >
                      등록된 발주 요청이 없습니다.
                    </td>
                  </tr>
                ) : (
                  visiblePurchaseOrders.map((po, idx) => {
                    const st = getPoStatusStyle(po.status);
                    const currentStatusKey = String(po.status || "PENDING").toUpperCase();
                    const isUpdating = updatingPoId === po.order_id;
                    return (
                      <tr key={po.order_id ?? idx}>
                        <td className="inv-tx-td">PO-{po.order_id ?? idx + 1}</td>
                        <td className="inv-tx-td">
                          <strong>{formatItemWithCategory(po)}</strong>
                        </td>
                        <td className="inv-tx-td">
                          <strong>{po.requested_quantity}</strong>
                        </td>
                        <td className="inv-tx-td">
                          <span
                            style={{
                              display: "inline-block",
                              padding: "2px 8px",
                              borderRadius: "9999px",
                              fontSize: "0.72rem",
                              fontWeight: 600,
                              background: st.bg,
                              color: st.color,
                              whiteSpace: "nowrap",
                            }}
                          >
                            {st.label}
                          </span>
                        </td>
                        <td className="inv-tx-td">
                          <select
                            className="inv-tx-select"
                            value={currentStatusKey}
                            disabled={!po.order_id || isUpdating}
                            onChange={(e) =>
                              handlePurchaseOrderStatusChange(po.order_id, e.target.value)
                            }
                            style={{ padding: "4px 8px", fontSize: "0.75rem", minWidth: "125px" }}
                          >
                            {PO_STATUS_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="inv-tx-td">{po.user_name || "-"}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {showOverflowPo && overflowPurchaseOrders.length > 0 && (
            <div
              style={{
                marginTop: "12px",
                padding: "10px",
                borderRadius: "8px",
                border: "1px solid rgba(148, 163, 184, 0.25)",
                background: "rgba(15, 23, 42, 0.45)",
              }}
            >
              <div className="inv-tx-table-wrap" style={{ maxHeight: "220px", overflowY: "auto", overflowX: "auto" }}>
                <table className="inv-tx-table">
                  <thead>
                    <tr>
                      <th className="inv-tx-th">발주번호</th>
                      <th className="inv-tx-th">품목</th>
                      <th className="inv-tx-th">요청수량</th>
                      <th className="inv-tx-th">상태</th>
                      <th className="inv-tx-th">등록한 담당자</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overflowPurchaseOrders.map((po, idx) => {
                      const st = getPoStatusStyle(po.status);
                      return (
                        <tr key={`ov-po-${po.order_id ?? idx}`}>
                          <td className="inv-tx-td">PO-{po.order_id ?? idx + 11}</td>
                          <td className="inv-tx-td">{formatItemWithCategory(po)}</td>
                          <td className="inv-tx-td">{po.requested_quantity}</td>
                          <td className="inv-tx-td">
                            <span
                              style={{
                                display: "inline-block",
                                padding: "2px 8px",
                                borderRadius: "9999px",
                                fontSize: "0.72rem",
                                fontWeight: 600,
                                background: st.bg,
                                color: st.color,
                                whiteSpace: "nowrap",
                              }}
                            >
                              {st.label}
                            </span>
                          </td>
                          <td className="inv-tx-td">{po.user_name || "-"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
