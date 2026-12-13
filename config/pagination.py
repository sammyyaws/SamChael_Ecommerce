from rest_framework.pagination import PageNumberPagination


class StandardPagination(PageNumberPagination):
    """Returns {count, next, previous, results}; the client can set ?page_size= up to 100."""

    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100
