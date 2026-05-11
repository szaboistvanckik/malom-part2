using System.ComponentModel;

namespace TaxManager
{
    public class TaxItem : INotifyPropertyChanged
    {
        private string name;
        private double baseAmount;
        private int taxRate;
        private DateTime dueDate;
        private bool isPaid;
        public string PaidColor => IsPaid ? "Green" : "Red";

        public event PropertyChangedEventHandler? PropertyChanged;

        public TaxItem(string name, double baseAmount, int taxRate, DateTime dueDate, bool isPaid)
        {
            this.name = name;
            this.baseAmount = baseAmount;
            this.taxRate = taxRate;
            this.dueDate = dueDate;
            this.isPaid = isPaid;
        }

        public TaxItem()
        {
            name = "";
            baseAmount = 0;
            taxRate = 0;
            dueDate = DateTime.Today;
            isPaid = false;
        }

        public string Name
        {
            get => name;
            set
            {
                name = value;
                PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(nameof(Name)));
            }
        }

        public double BaseAmount
        {
            get => baseAmount;
            set
            {
                baseAmount = value;
                PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(nameof(BaseAmount)));
                PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(nameof(TaxAmount)));
            }
        }

        public int TaxRate
        {
            get => taxRate;
            set
            {
                taxRate = value;
                PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(nameof(TaxRate)));
                PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(nameof(TaxAmount)));
            }
        }

        public DateTime DueDate
        {
            get => dueDate;
            set
            {
                dueDate = value;
                PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(nameof(DueDate)));
            }
        }

        public bool IsPaid
        {
            get => isPaid;
            set
            {
                isPaid = value;
                PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(nameof(IsPaid)));
                PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(nameof(PaidColor)));
            }
        }

        public double TaxAmount => baseAmount * (taxRate / 100.0);

        public TaxItem Clone()
        {
            return new TaxItem(name, baseAmount, taxRate, dueDate, isPaid);
        }
    }
}