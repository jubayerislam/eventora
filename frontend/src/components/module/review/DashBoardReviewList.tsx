"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Loader2, MessageSquareText, SlidersHorizontal, X } from "lucide-react";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { getReviews } from "@/components/services/review.service";
import { updateReviewStatusAction } from "@/components/services/review.actions";
import { useServerManagedDataTable } from "@/hooks/useServerManagedDataTable";
import { formatDhakaDate } from "@/components/DashboardCommonFile/statusStyles";
import {
	EmptyState,
	ErrorState,
	InitialsAvatar,
	ListBody,
	ListCard,
	ListFooter,
	ListPageHeader,
	ListToolbar,
	MobileSkeletonItems,
	SearchField,
	SortSelect,
	StarRating,
	StatusPill,
	StatusTabs,
	TableSkeletonRows,
	headRowClass,
	rowClass,
	sortValueFrom,
	thClass,
	thFirstClass,
	thLastClass,
	theadClass,
} from "@/components/DashboardCommonFile/listUI";
import { cn } from "@/lib/utils";
import { IReview, ModerationSuggestion, ReviewStatus } from "@/types/review.types";
import { ModerationDetails, ModerationSummary } from "./ModerationBadge";

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const REVIEW_STATUSES: ReviewStatus[] = ["PENDING", "APPROVED", "REJECTED"];
/** B3: filter by the moderation agent's suggestion */
const SUGGESTIONS: { value: ModerationSuggestion; label: string }[] = [
	{ value: "REJECT", label: "AI: reject" },
	{ value: "REVIEW", label: "AI: needs a check" },
	{ value: "APPROVE", label: "AI: approve" },
];

const STATUS_TABS = [
	{ value: "ALL", label: "All" },
	{ value: "PENDING", label: "Pending" },
	{ value: "APPROVED", label: "Approved" },
	{ value: "REJECTED", label: "Rejected" },
] as const;

/** Sort fields must match the server whitelist (REVIEW_SORT_FIELDS). */
const SORT_OPTIONS = [
	{ value: "default", label: "Newest first" },
	{ value: "createdAt:asc", label: "Oldest first" },
	{ value: "rating:desc", label: "Rating: high to low" },
	{ value: "rating:asc", label: "Rating: low to high" },
] as const;
const SORT_VALUES = new Set<string>(SORT_OPTIONS.map((option) => option.value));

const STATUS_OPTIONS: { label: string; value: ReviewStatus }[] = [
	{ label: "Approved — visible on the event page", value: "APPROVED" },
	{ label: "Rejected — hidden from the public", value: "REJECTED" },
	{ label: "Pending — awaiting moderation", value: "PENDING" },
];

const quickBtn =
	"inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:pointer-events-none disabled:opacity-50";

const DashBoardReviewListInner = () => {
	const queryClient = useQueryClient();
	const searchParams = useSearchParams();
	const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
	const [activeReview, setActiveReview] = useState<IReview | null>(null);
	const [selectedStatus, setSelectedStatus] = useState<ReviewStatus>("PENDING");
	const [updatingId, setUpdatingId] = useState<string | null>(null);
	const [searchInput, setSearchInput] = useState(searchParams.get("searchTerm") || "");

	const {
		optimisticPaginationState,
		optimisticSortingState,
		isRouteRefreshPending,
		updateParams,
		handlePaginationChange,
		handleSortingChange,
	} = useServerManagedDataTable({ searchParams, defaultPage: DEFAULT_PAGE, defaultLimit: DEFAULT_LIMIT });

	const currentPage = optimisticPaginationState.pageIndex + 1;
	const limit = optimisticPaginationState.pageSize;
	const statusFilter = searchParams.get("status") ?? "";
	const validStatusFilter = REVIEW_STATUSES.includes(statusFilter as ReviewStatus) ? statusFilter : "";
	const searchTerm = searchParams.get("searchTerm")?.trim() ?? "";
	const suggestionParam = searchParams.get("suggestion") ?? "";
	const suggestionFilter = SUGGESTIONS.some((s) => s.value === suggestionParam) ? suggestionParam : "";
	const rawSortValue = sortValueFrom(optimisticSortingState);
	const sortValue = SORT_VALUES.has(rawSortValue) ? rawSortValue : "default";

	const queryString = useMemo(() => {
		const params = new URLSearchParams({ page: String(currentPage), limit: String(limit) });
		if (validStatusFilter) params.set("status", validStatusFilter);
		if (searchTerm) params.set("searchTerm", searchTerm);
		if (suggestionFilter) params.set("suggestion", suggestionFilter);
		if (sortValue !== "default") {
			const [sortBy, sortOrder] = sortValue.split(":");
			params.set("sortBy", sortBy);
			params.set("sortOrder", sortOrder);
		}
		return params.toString();
	}, [currentPage, limit, validStatusFilter, searchTerm, suggestionFilter, sortValue]);

	const { data: reviewResponse, isLoading, isFetching, isError, error, refetch } = useQuery({
		queryKey: ["admin-reviews", queryString],
		queryFn: () => getReviews(queryString),
		placeholderData: keepPreviousData,
	});

	const { mutateAsync, isPending } = useMutation({
		mutationFn: ({ reviewId, nextStatus }: { reviewId: string; nextStatus: ReviewStatus }) =>
			updateReviewStatusAction(reviewId, nextStatus),
	});

	const reviews: IReview[] =
		reviewResponse?.success && Array.isArray(reviewResponse.data?.data) ? reviewResponse.data.data : [];

	const meta = reviewResponse?.data?.meta;
	const total = reviewResponse?.success ? meta?.total ?? reviews.length : 0;
	const pageLimit = meta?.limit || limit;
	const isRefreshing = !isLoading && (isFetching || isRouteRefreshPending);

	const currentTab = validStatusFilter || "ALL";
	const hasActiveFilters = Boolean(validStatusFilter || searchTerm || suggestionFilter || sortValue !== "default");

	const handleSearch = () => updateParams({ searchTerm: searchInput.trim() || undefined });
	const handleTabChange = (value: string) => updateParams({ status: value === "ALL" ? undefined : value });
	const handleSortChange = (value: string) => {
		if (value === "default") {
			handleSortingChange([]);
			return;
		}
		const [sortBy, sortOrder] = value.split(":");
		handleSortingChange([{ id: sortBy, desc: sortOrder === "desc" }]);
	};
	const clearAll = () => {
		setSearchInput("");
		updateParams({ status: undefined, searchTerm: undefined, suggestion: undefined, sortBy: undefined, sortOrder: undefined });
	};

	const openStatusModal = (review: IReview) => {
		setActiveReview(review);
		setSelectedStatus(review.status);
		setIsStatusModalOpen(true);
	};

	const handleStatusUpdate = async (review: IReview, nextStatus: ReviewStatus) => {
		const toastId = toast.loading("Updating review status...");

		if (!review?.id || !nextStatus) {
			toast.error("Missing review id or status.", { id: toastId });
			return false;
		}

		setUpdatingId(review.id);
		try {
			const response = await mutateAsync({ reviewId: review.id, nextStatus });

			if (!response.success) {
				toast.error(response.message || "Failed to update review status.", { id: toastId });
				return false;
			}

			await Promise.all([
				queryClient.invalidateQueries({ queryKey: ["admin-reviews"] }),
				queryClient.invalidateQueries({ queryKey: ["event", review.event_id] }),
			]);
			toast.success(response.message || "Review status updated.", { id: toastId });
			return true;
		} catch (err: unknown) {
			const message = err instanceof Error ? err.message : "Failed to update review status.";
			toast.error(message, { id: toastId });
			return false;
		} finally {
			setUpdatingId(null);
		}
	};

	const handleModalSubmit = async () => {
		if (!activeReview) return;
		const ok = await handleStatusUpdate(activeReview, selectedStatus);
		if (ok) setIsStatusModalOpen(false);
	};

	const renderRowActions = (review: IReview) => {
		const busy = updatingId === review.id;
		const disabled = isPending;
		return (
			<div className="flex items-center justify-end gap-1">
				{busy && <Loader2 className="mr-1 h-4 w-4 animate-spin text-primary" aria-label="Updating" />}
				{review.status !== "APPROVED" && (
					<button
						type="button"
						disabled={disabled}
						onClick={() => handleStatusUpdate(review, "APPROVED")}
						aria-label={`Approve review by ${review.customer?.name ?? "customer"}`}
						className={cn(quickBtn, "text-emerald-700 hover:bg-emerald-50")}
					>
						<Check size={14} aria-hidden="true" /> Approve
					</button>
				)}
				{review.status !== "REJECTED" && (
					<button
						type="button"
						disabled={disabled}
						onClick={() => handleStatusUpdate(review, "REJECTED")}
						aria-label={`Reject review by ${review.customer?.name ?? "customer"}`}
						className={cn(quickBtn, "text-rose-700 hover:bg-rose-50")}
					>
						<X size={14} aria-hidden="true" /> Reject
					</button>
				)}
				<button
					type="button"
					disabled={disabled}
					onClick={() => openStatusModal(review)}
					aria-label={`Change status of review by ${review.customer?.name ?? "customer"}`}
					title="Change status"
					className={cn(quickBtn, "px-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900")}
				>
					<SlidersHorizontal size={14} aria-hidden="true" />
				</button>
			</div>
		);
	};

	return (
		<div className="mx-auto w-full space-y-6 pb-10">
			<ListPageHeader
				title="Reviews"
				total={total}
				description="Moderate customer reviews before they appear on event pages."
			/>

			<ListCard>
				<StatusTabs tabs={STATUS_TABS} value={currentTab} onChange={handleTabChange} />

				<ListToolbar>
					<SearchField
						id="review-search"
						label="Search reviews"
						placeholder="Search review comments"
						value={searchInput}
						onChange={setSearchInput}
						onSubmit={handleSearch}
					/>
					<label htmlFor="review-suggestion" className="sr-only">AI suggestion</label>
					<select
						id="review-suggestion"
						value={suggestionFilter}
						onChange={(e) => updateParams({ suggestion: e.target.value || undefined })}
						className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
					>
						<option value="">All AI suggestions</option>
						{SUGGESTIONS.map((s) => (
							<option key={s.value} value={s.value}>{s.label}</option>
						))}
					</select>
					<SortSelect
						id="review-sort"
						value={sortValue}
						options={SORT_OPTIONS}
						onChange={handleSortChange}
						showReset={hasActiveFilters}
						onReset={clearAll}
					/>
				</ListToolbar>

				<ListBody isLoading={isLoading} isRefreshing={isRefreshing}>
					{isError ? (
						<ErrorState
							message={error instanceof Error ? error.message : "We couldn't load reviews."}
							onRetry={() => refetch()}
						/>
					) : (
						<>
							{/* Mobile list */}
							<ul className="divide-y divide-slate-100 md:hidden">
								{isLoading ? (
									<MobileSkeletonItems />
								) : (
									reviews.map((review) => (
										<li key={review.id} className="space-y-2 p-4">
											<div className="flex items-start justify-between gap-3">
												<div className="min-w-0">
													<p className="line-clamp-1 font-medium text-slate-900">{review.event?.title || "Event"}</p>
													<p className="truncate text-xs text-slate-500">
														{review.customer?.name || "Customer"} · {formatDhakaDate(review.createdAt)}
													</p>
												</div>
												<StatusPill status={review.status} />
											</div>
											<StarRating value={review.rating} />
											<p className="line-clamp-3 text-sm text-slate-600">{review.comment}</p>
												<ModerationSummary analysis={review.analysis} compact />
											{renderRowActions(review)}
										</li>
									))
								)}
							</ul>

							{/* Desktop table */}
							<div className="hidden overflow-x-auto md:block">
								<table className="w-full min-w-[1180px] text-left">
									<caption className="sr-only">Reviews</caption>
									<thead className={theadClass}>
										<tr className={headRowClass}>
											<th scope="col" className={thFirstClass}>Review</th>
											<th scope="col" className={thClass}>Event</th>
											<th scope="col" className={thClass}>Customer</th>
											<th scope="col" className={thClass}>Date</th>
											<th scope="col" className={thClass}>Status</th>
											<th scope="col" className={thClass}>AI suggestion</th>
											<th scope="col" className={thLastClass}>
												<span className="sr-only">Actions</span>
											</th>
										</tr>
									</thead>
									<tbody className="divide-y divide-slate-100">
										{isLoading && <TableSkeletonRows columns={7} />}

										{!isLoading &&
											reviews.map((review) => (
												<tr key={review.id} className={cn(rowClass, "align-top")}>
													<td className="max-w-[380px] py-4 pl-6 pr-3">
														<StarRating value={review.rating} />
														<p className="mt-1.5 line-clamp-2 text-sm text-slate-600" title={review.comment}>
															{review.comment}
														</p>
													</td>
													<td className="px-3 py-4">
														<p className="line-clamp-2 max-w-[220px] text-sm font-medium text-slate-900">
															{review.event?.title || "—"}
														</p>
													</td>
													<td className="px-3 py-4">
														{review.customer ? (
															<div className="flex items-center gap-2.5">
																<InitialsAvatar name={review.customer.name} />
																<div className="min-w-0 max-w-[200px]">
																	<p className="truncate text-sm font-medium text-slate-900">{review.customer.name}</p>
																	<p className="truncate text-xs text-slate-500">{review.customer.email}</p>
																</div>
															</div>
														) : (
															<span className="text-sm text-slate-400">—</span>
														)}
													</td>
													<td className="whitespace-nowrap px-3 py-4 text-sm text-slate-600">
														{formatDhakaDate(review.createdAt)}
													</td>
													<td className="px-3 py-4">
														<StatusPill status={review.status} />
													</td>
													<td className="px-3 py-4">
														<ModerationSummary analysis={review.analysis} />
													</td>
													<td className="py-4 pl-3 pr-6">
														{renderRowActions(review)}
													</td>
												</tr>
											))}
									</tbody>
								</table>
							</div>

							{!isLoading && reviews.length === 0 && (
								<EmptyState
									icon={MessageSquareText}
									title={hasActiveFilters ? "No reviews match your filters" : "No reviews yet"}
									description={
										hasActiveFilters
											? "Try a different search or status."
											: "Customer reviews will appear here for moderation."
									}
									action={
										hasActiveFilters && (
											<Button variant="outline" size="sm" className="rounded-xl" onClick={clearAll}>
												Clear filters
											</Button>
										)
									}
								/>
							)}
						</>
					)}
				</ListBody>

				{!isError && (
					<ListFooter
						page={currentPage}
						limit={pageLimit}
						rowCount={reviews.length}
						total={total}
						noun="reviews"
						isLoading={isFetching || isRouteRefreshPending}
						onPageChange={(page) => handlePaginationChange({ pageIndex: page - 1, pageSize: limit })}
					/>
				)}
			</ListCard>

			<Dialog
				open={isStatusModalOpen}
				onOpenChange={(open) => {
					setIsStatusModalOpen(open);
					if (!open) setActiveReview(null);
				}}
			>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Change review status</DialogTitle>
						<DialogDescription>Only approved reviews are shown on the public event page.</DialogDescription>
					</DialogHeader>

					{activeReview && (
						<div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
							<div className="flex items-center justify-between gap-3">
								<p className="truncate text-sm font-medium text-slate-900">
									{activeReview.event?.title || "Event"}
								</p>
								<StatusPill status={activeReview.status} />
							</div>
							<div className="flex items-center gap-2 text-xs text-slate-500">
								<StarRating value={activeReview.rating} size={12} />
								<span>by {activeReview.customer?.name || "Customer"}</span>
							</div>
							<p className="line-clamp-3 text-sm text-slate-600">{activeReview.comment}</p>
						</div>
					)}
					{activeReview?.analysis && <ModerationDetails analysis={activeReview.analysis} />}

					<div className="space-y-2">
						<label htmlFor="review-status-select" className="text-sm font-medium text-slate-700">
							New status
						</label>
						<select
							id="review-status-select"
							value={selectedStatus}
							onChange={(e) => setSelectedStatus(e.target.value as ReviewStatus)}
							className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
							disabled={isPending}
						>
							{STATUS_OPTIONS.map((option) => (
								<option key={option.value} value={option.value}>
									{option.label}
								</option>
							))}
						</select>
					</div>

					<DialogFooter>
						<Button
							type="button"
							variant="outline"
							className="rounded-xl"
							onClick={() => setIsStatusModalOpen(false)}
							disabled={isPending}
						>
							Cancel
						</Button>
						<Button
							type="button"
							className="rounded-xl"
							onClick={handleModalSubmit}
							disabled={isPending || !activeReview || selectedStatus === activeReview?.status}
						>
							{isPending ? "Saving..." : "Save changes"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
};

/** `useSearchParams` requires a Suspense boundary for prerendering. */
const DashBoardReviewList = () => (
	<Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-slate-200/60" />}>
		<DashBoardReviewListInner />
	</Suspense>
);

export default DashBoardReviewList;
